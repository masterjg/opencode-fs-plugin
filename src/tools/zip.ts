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
  closedObject,
  defineArchiveTool,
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

type ZipInput = Static<typeof ZipSchema>;
type UnzipInput = Static<typeof UnzipSchema>;

const zipName = Type.String({ minLength: 1 });
const zipPaths = Type.Array(zipName, { minItems: 1 });

const ZipSchema = closedObject({
  level: Type.Optional(Type.Integer({ minimum: 0, maximum: 9, description: "Compression level." })),
  archive: archivePathField("ZIP archive to create."),
  paths: Type.Optional(zipPaths),
  input: archiveTextField("Text data to archive when paths are omitted."),
  member: archiveTextField("Archive member name for stream input."),
});

const UnzipSchema = closedObject({
  archive: archivePathField("ZIP archive to read."),
  mode: Type.Optional(Type.Union([Type.Literal("extract"), Type.Literal("list")], { description: "Operation. Default: extract." })),
  directory: archiveTextField("Destination directory (`-d`)."),
  overwrite: Type.Optional(Type.Boolean({ description: "Overwrite existing files (`-o`)." })),
  noOverwrite: Type.Optional(Type.Boolean({ description: "Never overwrite (`-n`)." })),
});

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

/**
 * Executes one zip create request.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param io - Tool IO for stream input.
 * @returns The tool result.
 */
async function runZip(...[ctx, input, io]: [RunContext, ZipInput, IO]): Promise<ToolResult> {
  const archive: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, input.archive);
  const requestedPaths: string[] = input.paths ?? [];
  if (requestedPaths.length > 0) {
    return createFromPaths(ctx, input, requestedPaths, archive);
  }
  return createFromStream({ ctx, input, io, archive });
}

/**
 * Grants access to one resolved ZIP path.
 *
 * @param ctx - Run context.
 * @param target - Resolved path.
 * @returns The permission assertion.
 */
const grantZipPath = (ctx: RunContext, target: ResolvedTarget): Promise<void> =>
  ctx.permission.assert([{ target, boundary: outputBoundary(target.full) }]);

export const zipTool: ToolSpec<ZipInput> = defineArchiveTool(
  "sink",
  "zip",
  "Create ZIP archives with common `zip` semantics (`-r` is implicit, compression level 0-9). " +
    "Accepts `input`/`member` stream data and can consume pipe stdin.",
  ZipSchema,
  runZip,
  true,
);

/**
 * Creates a one-member ZIP from inline text or piped stdin.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param io - Tool IO carrying stdin.
 * @param archive - Resolved output target.
 * @returns The tool result.
 */
const createFromStream = async ({
  ctx,
  input,
  io,
  archive,
}: {
  readonly ctx: RunContext;
  readonly input: ZipInput;
  readonly io: IO;
  readonly archive: ResolvedTarget;
}): Promise<ToolResult> => {
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? "stdin");
  if (name === undefined) throw new FsError("member must not be empty.", "invalid");
  await grantZipPath(ctx, archive);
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
  await writeArchiveOutput(ctx, archive.full, await finishZip(writer));
  return textResult("", { archive: input.archive, members: 1 });
};

/**
 * Finalizes a ZIP writer and collects its encoded bytes.
 *
 * @param writer - ZIP writer.
 * @returns Archive bytes.
 * @remarks The writer is finalized by this call.
 */
async function finishZip(writer: ZipWriter): Promise<Buffer> {
  writer.end();
  return collect(writer.outputStream as AsyncIterable<Buffer>);
}

/** Creates a ZIP from the requested filesystem paths.
 *
 * @param ctx - Run context.
 * @param input - Validated zip input.
 * @param requestedPaths - Requested source paths.
 * @param archive - Resolved output target.
 * @returns The tool result.
 */
const createFromPaths = async (
  ctx: RunContext,
  input: ZipInput,
  requestedPaths: string[],
  archive: ResolvedTarget,
): Promise<ToolResult> => {
  const members: Member[] = await collectRequested(ctx, requestedPaths);
  await assertArchiveSourcePermissions(ctx, members, archive);

  const writer: ZipWriter = new ZipWriter();
  await addMembers(
    ctx,
    writer,
    members,
    input.level ?? 6,
  );
  await writeArchiveOutput(ctx, archive.full, await finishZip(writer));
  return textResult("", { archive: input.archive, members: members.length });
};

/** Collects requested paths and their directory descendants as members.
 *
 * @param ctx - Run context.
 * @param requestedPaths - Requested source paths.
 * @returns Collected members in walk order.
 * @remarks Directory sources are walked with hidden entries included.
 */
async function collectRequested(ctx: RunContext, requestedPaths: string[]): Promise<Member[]> {
  throwIfAborted(ctx.signal);
  const members: Member[] = [];
  for (const requested of requestedPaths) {
    throwIfAborted(ctx.signal);
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    const base: string = path.basename(path.resolve(requested));
    const member: Member = { name: base, full: target.full, stats };
    members.push(member);
    if (!stats.isDirectory()) continue;
    members.push(...await walkArchiveMembers(target.full, base, {
      concurrency: ctx.concurrency,
      signal: ctx.signal,
    }));
  }
  return members;
}

/** Adds every collected member to a ZIP writer.
 *
 * @param ctx - Run context.
 * @param writer - ZIP writer.
 * @param members - Members to add.
 * @param level - Compression level.
 * @returns Nothing.
 * @remarks Entries are appended in collection order.
 */
const addMembers = async (ctx: RunContext, writer: ZipWriter, members: Member[], level: number): Promise<void> => {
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
};

/**
 * Adds one directory entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - Directory member.
 */
function addDirectory(writer: ZipWriter, member: Member): void {
  const name: string = archiveName(member.name);
  writer.addEmptyDirectory(`${name}/`, {
    mtime: member.stats.mtime,
    mode: Number(member.stats.mode) & 0o7777,
  });
}

/**
 * Adds one symlink entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - Symlink member.
 * @returns Nothing.
 */
const addSymlink = async (writer: ZipWriter, member: Member): Promise<void> => {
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
};

/**
 * Adds one regular file entry to a ZIP writer.
 *
 * @param writer - ZIP writer.
 * @param member - File member.
 * @param level - Compression level.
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

/** Executes one unzip request.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @returns The tool result.
 * @remarks The ZIP file is closed after extraction.
 */
async function runUnzip(...[ctx, input]: [RunContext, UnzipInput]): Promise<ToolResult> {
  const archive: ResolvedTarget = await ctx.sandbox.resolveFollow(input.archive);
  await grantZipPath(ctx, archive);
  const buffer: Buffer = await fs.readFile(archive.full).catch((error: unknown) : never => {
    throw fromErrno(error);
  });
  const zip: ZipContents = await openZip(buffer);
  const rootTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
  const root: string = rootTarget.full;
  if (input.mode === "list") {
    return listEntries(ctx, input, zip.entries);
  }

  const planned: PlannedZipEntry[] = await planEntries(ctx, zip, input, root);
  const names: string[] = await runArchiveExtraction(ctx, {
    nameOf: (item: PlannedZipEntry) : string => item.name,
    modeOf: (item: PlannedZipEntry) : number => item.mode,
    prepare: async () : Promise<void> => {
      await fs.mkdir(root, { recursive: true });
    },
    root: rootTarget,
    sources: planned,
    plan: (item: PlannedZipEntry) : Promise<PlannedZipEntry> => Promise.resolve(item),
    write: async (item: PlannedZipEntry) : Promise<void> => {
      await materializeArchiveEntry(ctx, {
        kind: item.kind,
        target: item.target,
        data: item.kind === "file" ? await collect(await openEntry(zip.file, item.entry)) : undefined,
        mode: item.mode,
        linkname: item.linkname,
      });
    },
  });
  zip.file.close();
  return archiveResult(input.archive, names);
}

const unzipSpec: ToolSpec<UnzipInput> = {
  mutates: true,
  pipeable: false,
  schema: UnzipSchema,
  name: "unzip",
  description: "List or extract ZIP archives with common `unzip` semantics (`-l`, `-d`, `-o`, `-n`).",
  run: runUnzip,
};

export { unzipSpec as unzipTool };

/**
 * Lists ZIP entry names.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @param entries - Parsed ZIP entries.
 * @returns The listing result.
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
 * Resolves destinations and overwrite decisions for every ZIP entry.
 *
 * @param ctx - Run context.
 * @param input - Validated unzip input.
 * @param zip - Parsed ZIP contents.
 * @param root - Extraction root path.
 * @returns Planned entries in archive order.
 */
async function planEntries(
  ctx: RunContext,
  zip: ZipContents,
  input: UnzipInput,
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
 * Reads and validates the target stored in a symlink entry.
 *
 * @param file - Open ZIP file.
 * @param entry - Symlink entry.
 * @returns The validated link target.
 */
const readLinkname = async (file: yauzl.ZipFile, entry: yauzl.Entry): Promise<string> => {
  const linkname: string = (await collect(await openEntry(file, entry))).toString("utf8");
  assertSafeLinkTarget(linkname);
  return linkname;
};

/**
 * Maps a ZIP entry to an extraction kind.
 *
 * @param entry - ZIP entry.
 * @returns The entry kind.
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
 * Derives the permission bits for a ZIP entry.
 *
 * @param entry - ZIP entry.
 * @param kind - Entry kind.
 * @returns The entry mode.
 */
function entryMode(entry: yauzl.Entry, kind: EntryKind): number {
  const unixMode: number = entry.externalFileAttributes >>> 16;
  return unixMode !== 0 ? unixMode & 0o7777 : kind === "directory" ? 0o755 : 0o644;
}

/**
 * Applies overwrite policy to one planned destination.
 *
 * @param input - Validated unzip input.
 * @param full - Destination path.
 * @param plannedPaths - Destinations already planned.
 * @returns Whether to skip the entry.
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

/** Opens a ZIP buffer and reads all central-directory entries.
 *
 * @param buffer - ZIP archive bytes.
 * @returns The open file and its entries.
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
 * Opens the decompressed byte stream for one ZIP entry.
 *
 * @param file - Open ZIP file.
 * @param entry - Entry to read.
 * @returns The entry payload stream.
 */
async function openEntry(file: yauzl.ZipFile, entry: yauzl.Entry): Promise<AsyncIterable<Buffer>> {
  return new Promise((resolve: (value: AsyncIterable<Buffer> | PromiseLike<AsyncIterable<Buffer>>) => void, reject: (reason?: unknown) => void) : void => {
    file.openReadStream(entry, (error: Error | null, stream: Readable) : void => {
      if (error === null) {
        resolve(stream as AsyncIterable<Buffer>);
      } else {
        reject(fromErrno(error));
      }
    });
  });
}
