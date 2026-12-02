import { pathExists } from "../core/fsutil.js";
import { ZipFile as ZipWriter } from "yazl";
import * as yauzl from "yauzl";
import { Type, type Static } from "@sinclair/typebox";
import {
  archiveKindFromMode,
  archiveName,
  archivePathField,
  archiveResult,
  archiveTextField,
  assertArchiveSourcePermissions,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  requireToolInput,
  runArchiveExtraction,
  safeMemberPath,
  walkArchiveMembers,
  writeArchiveOutput,
  type SourceMember,
} from "../core/archive-util.js";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import type { Readable } from "node:stream";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import {
  assertSafeLinkTarget,
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
} from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const ZipSchema = Type.Object(
  {
    archive: archivePathField("ZIP archive to create."),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
    level: Type.Optional(Type.Integer({
      minimum: 0,
      maximum: 9,
      description: "Compression level.",
    })),
    input: archiveTextField("Text data to archive when paths are omitted."),
    member: archiveTextField("Archive member name for stream input."),
  },
  { additionalProperties: false },
);

const UnzipSchema = Type.Object(
  {
    archive: archivePathField("ZIP archive to read."),
    mode: Type.Optional(
      Type.Union([Type.Literal("extract"), Type.Literal("list")], { description: "Operation. Default: extract." }),
    ),
    directory: archiveTextField("Destination directory (`-d`)."),
    overwrite: Type.Optional(Type.Boolean({ description: "Overwrite existing files (`-o`)." })),
    noOverwrite: Type.Optional(Type.Boolean({ description: "Never overwrite (`-n`)." })),
  },
  { additionalProperties: false },
);

type ZipInput = Static<typeof ZipSchema>;
type UnzipInput = Static<typeof UnzipSchema>;

type ArchiveTarget = Awaited<ReturnType<typeof planArchiveTarget>>;
type EntryKind = "file" | "directory" | "symlink";
type Member = SourceMember;

interface PlannedZipEntry {
  entry: yauzl.Entry;
  name: string;
  kind: EntryKind;
  target: ArchiveTarget;
  linkname: string | undefined;
  mode: number;
}

export const zipTool: ToolSpec<ZipInput> = {
  name: "zip",
  description:
    "Create ZIP archives with common `zip` semantics (`-r` is implicit, compression level 0-9). " +
    "Accepts `input`/`member` stream data and can consume pipe stdin.",
  schema: ZipSchema,
  pipeable: "sink",
  mutates: true,
  async run(ctx: RunContext, input: { input?: string; paths?: string[]; member?: string; level?: number; archive: string; }, io: IO) : Promise<ToolResult> {
    const archive: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, input.archive);
    const requestedPaths: string[] = input.paths ?? [];
    if (requestedPaths.length === 0) {
      return createFromStream(
        ctx,
        input,
        io,
        archive,
      );
    }
    return createFromPaths(
      ctx,
      input,
      requestedPaths,
      archive,
    );
  },
};

/**
 * @param ctx -
 * @param input -
 * @param io -
 * @param archive -
 * @returns
 */
async function createFromStream(ctx: RunContext, input: ZipInput, io: IO, archive: ResolvedTarget): Promise<ToolResult> {
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? "stdin");
  if (name === undefined) throw new FsError("member must not be empty.", "invalid");
  await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);
  const writer: ZipWriter = new ZipWriter();
  const level: number = input.level ?? 6;
  writer.addBuffer(
    data,
    archiveName(name),
    {
      mtime: new Date(),
      mode: 0o644,
      compress: level !== 0,
      compressionLevel: level,
    },
  );
  writer.end();
  const streamed: Buffer = await collect(writer.outputStream as AsyncIterable<Buffer>);
  await writeArchiveOutput(ctx, archive.full, streamed);
  return textResult("", { archive: input.archive, members: 1 });
}

/**
 * @param ctx -
 * @param input -
 * @param requestedPaths -
 * @param archive -
 * @returns
 */
async function createFromPaths(
  ctx: RunContext,
  input: ZipInput,
  requestedPaths: string[],
  archive: ResolvedTarget,
): Promise<ToolResult> {
  const members: Member[] = await collectRequested(ctx, requestedPaths);
  await assertArchiveSourcePermissions(ctx, members, archive);

  const writer: ZipWriter = new ZipWriter();
  await addMembers(
    ctx,
    writer,
    members,
    input.level ?? 6,
  );
  writer.end();
  const data: Buffer = await collect(writer.outputStream as AsyncIterable<Buffer>);
  await writeArchiveOutput(ctx, archive.full, data);
  return textResult("", { archive: input.archive, members: members.length });
}

/**
 * @param ctx -
 * @param requestedPaths -
 * @returns
 */
async function collectRequested(ctx: RunContext, requestedPaths: string[]): Promise<Member[]> {
  const members: Member[] = [];
  for (const requested of requestedPaths) {
    throwIfAborted(ctx.signal);
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    const base: string = path.basename(path.resolve(requested));
    members.push({
      name: base,
      full: target.full,
      stats,
    });
    if (stats.isDirectory()) {
      members.push(...await walkArchiveMembers(target.full, base, {
        concurrency: ctx.concurrency,
        signal: ctx.signal,
      }));
    }
  }
  return members;
}

/**
 * @param ctx -
 * @param writer -
 * @param members -
 * @param level -
 * @returns
 */
async function addMembers(ctx: RunContext, writer: ZipWriter, members: Member[], level: number): Promise<void> {
  for (const member of members) {
    throwIfAborted(ctx.signal);
    if (member.stats.isDirectory()) {
      addDirectory(writer, member);
    } else if (member.stats.isSymbolicLink()) {
      await addSymlink(writer, member);
    } else {
      addFile(
        writer,
        member,
        level,
      );
    }
  }
}

/**
 * @param writer -
 * @param member -
 */
function addDirectory(writer: ZipWriter, member: Member): void {
  const name: string = archiveName(member.name);
  writer.addEmptyDirectory(`${name}/`, {
    mtime: member.stats.mtime,
    mode: Number(member.stats.mode) & 0o7777,
  });
}

/**
 * @param writer -
 * @param member -
 * @returns
 */
async function addSymlink(writer: ZipWriter, member: Member): Promise<void> {
  const name: string = archiveName(member.name);
  writer.addBuffer(
    Buffer.from(await fs.readlink(member.full)),
    name,
    {
      mtime: member.stats.mtime,
      mode: 0o120777,
      compress: true,
    },
  );
}

/**
 * @param writer -
 * @param member -
 * @param level -
 */
function addFile(writer: ZipWriter, member: Member, level: number): void {
  const name: string = archiveName(member.name);
  writer.addFile(
    member.full,
    name,
    {
      mtime: member.stats.mtime,
      mode: Number(member.stats.mode) & 0o7777,
      compress: level !== 0,
      compressionLevel: level,
    },
  );
}

export const unzipTool: ToolSpec<UnzipInput> = {
  name: "unzip",
  description: "List or extract ZIP archives with common `unzip` semantics (`-l`, `-d`, `-o`, `-n`).",
  schema: UnzipSchema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { directory?: string; mode?: "list" | "extract"; overwrite?: boolean; noOverwrite?: boolean; archive: string; }) : Promise<ToolResult> {
    const archive: ResolvedTarget = await ctx.sandbox.resolveFollow(input.archive);
    await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);
    const buffer: Buffer = await fs.readFile(archive.full).catch((error: unknown) : never => {
      throw fromErrno(error);
    });
    const zip: ZipContents = await openZip(buffer);
    const rootTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
    const root: string = rootTarget.full;
    if (input.mode === "list") {
      return listEntries(
        ctx,
        input,
        zip.entries,
      );
    }

    const planned: PlannedZipEntry[] = await planEntries(
      ctx,
      input,
      zip,
      root,
    );
    const names: string[] = await runArchiveExtraction(ctx, {
      sources: planned,
      root: rootTarget,
      plan: (item: PlannedZipEntry) : Promise<PlannedZipEntry> => Promise.resolve(item),
      write: async (item: PlannedZipEntry) : Promise<void> => {
        await materializeArchiveEntry(ctx, {
          target: item.target,
          kind: item.kind,
          mode: item.mode,
          data: item.kind === "file" ? await collect(await openEntry(zip.file, item.entry)) : undefined,
          linkname: item.linkname,
        });
      },
      nameOf: (item: PlannedZipEntry) : string => item.name,
      modeOf: (item: PlannedZipEntry) : number => item.mode,
      prepare: async () : Promise<void> => {
        await fs.mkdir(root, { recursive: true });
      },
    });
    zip.file.close();
    return archiveResult(input.archive, names);
  },
};

/**
 * @param ctx -
 * @param input -
 * @param entries -
 * @returns
 */
function listEntries(ctx: RunContext, input: UnzipInput, entries: yauzl.Entry[]): ToolResult {
  const names: string[] = [];
  for (const entry of entries) {
    throwIfAborted(ctx.signal);
    names.push(entry.fileName);
  }
  return archiveResult(input.archive, names, true);
}

/**
 * @param ctx -
 * @param input -
 * @param zip -
 * @param root -
 * @returns
 */
async function planEntries(
  ctx: RunContext,
  input: UnzipInput,
  zip: ZipContents,
  root: string,
): Promise<PlannedZipEntry[]> {
  const planned: PlannedZipEntry[] = [];
  const plannedPaths: Set<string> = new Set<string>();
  for (const entry of zip.entries) {
    throwIfAborted(ctx.signal);
    const name: string | undefined = safeMemberPath(entry.fileName);
    if (name === undefined) continue;
    const kind: EntryKind = entryKind(entry);
    const mode: number = entryMode(entry, kind);
    const target: ArchiveTarget = await planArchiveTarget(ctx, root, name, kind);
    if (kind !== "directory" && await shouldSkip(
      input,
      target.full,
      plannedPaths,
    )) continue;
    const linkname: string | undefined = kind === "symlink" ? await readLinkname(zip.file, entry) : undefined;
    plannedPaths.add(target.full);
    planned.push({
      entry,
      name,
      kind,
      target,
      linkname,
      mode,
    });
  }
  return planned;
}

/**
 * @param file -
 * @param entry -
 * @returns
 */
async function readLinkname(file: yauzl.ZipFile, entry: yauzl.Entry): Promise<string> {
  const linkname: string = (await collect(await openEntry(file, entry))).toString("utf8");
  assertSafeLinkTarget(linkname);
  return linkname;
}

/**
 * @param entry -
 * @returns
 */
function entryKind(entry: yauzl.Entry): EntryKind {
  const unixMode: number = entry.externalFileAttributes >>> 16;
  const hasUnixMode: boolean = unixMode !== 0;
  return entry.fileName.endsWith("/")
    ? "directory"
    : hasUnixMode && archiveKindFromMode(unixMode) === "symlink"
      ? "symlink"
      : "file";
}

/**
 * @param entry -
 * @param kind -
 * @returns
 */
function entryMode(entry: yauzl.Entry, kind: EntryKind): number {
  const unixMode: number = entry.externalFileAttributes >>> 16;
  return unixMode !== 0 ? unixMode & 0o7777 : kind === "directory" ? 0o755 : 0o644;
}

/**
 * @param input -
 * @param full -
 * @param plannedPaths -
 * @returns
 */
async function shouldSkip(input: UnzipInput, full: string, plannedPaths: Set<string>): Promise<boolean> {
  if (input.noOverwrite === true && (plannedPaths.has(full) || (await pathExists(full)))) return true;
  if (input.overwrite !== true && (await pathExists(full))) {
    throw new FsError(`File exists: "${full}"`, "exists");
  }
  return false;
}

interface ZipContents {
  file: yauzl.ZipFile;
  entries: yauzl.Entry[];
}

/**
 * @param buffer -
 * @returns
 */
async function openZip(buffer: Buffer): Promise<ZipContents> {
  return new Promise((resolve: (value: ZipContents | PromiseLike<ZipContents>) => void, reject: (reason?: unknown) => void) : void => {
    yauzl.fromBuffer(
      buffer,
      { lazyEntries: true },
      (error: Error | null, file: yauzl.ZipFile) : void => {
      if (error !== null) {
        reject(fromErrno(error));
        return;
      }
      const entries: yauzl.Entry[] = [];
      file.on("entry", (entry: yauzl.Entry) : void => {
        entries.push(entry);
        file.readEntry();
      });
      file.on("end", () : void => { resolve({ file, entries }); });
      file.on("error", (zipError: Error) : void => { reject(fromErrno(zipError)); });
      file.readEntry();
    },
    );
  });
}

/**
 * @param file -
 * @param entry -
 * @returns
 */
async function openEntry(file: yauzl.ZipFile, entry: yauzl.Entry): Promise<AsyncIterable<Buffer>> {
  return new Promise((resolve: (value: AsyncIterable<Buffer> | PromiseLike<AsyncIterable<Buffer>>) => void, reject: (reason?: unknown) => void) : void => {
    file.openReadStream(entry, (error: Error | null, stream: Readable) : void => {
      if (error !== null) {
        reject(fromErrno(error));
        return;
      }
      resolve(stream as AsyncIterable<Buffer>);
    });
  });
}
