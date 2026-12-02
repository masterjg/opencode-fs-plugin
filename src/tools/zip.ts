import { ZipFile as ZipWriter } from "yazl";
import * as yauzl from "yauzl";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Readable } from "node:stream";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import {
  assertArchivePlan,
  assertArchiveSymlinkPlan,
  assertSafeLinkTarget,
  chmodDirectoryNoFollow,
  finalDirectoryPlans,
  outputBoundary,
  resolveArchiveTarget,
  resolveOutputTarget,
  safeDirectoryMode,
  safeMode,
  throwIfAborted,
  writeOutput,
} from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { WalkEntry } from "../core/fsutil.js";

const ZipSchema: TObject<{ archive: TString; paths: TOptional<TArray<TString>>; level: TOptional<TInteger>; input: TOptional<TString>; member: TOptional<TString>; }> = Type.Object(
  {
    archive: Type.String({ minLength: 1, description: "ZIP archive to create." }),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { minItems: 1 })),
    level: Type.Optional(Type.Integer({
      minimum: 0,
      maximum: 9,
      description: "Compression level.",
    })),
    input: Type.Optional(Type.String({ description: "Text data to archive when paths are omitted." })),
    member: Type.Optional(Type.String({ description: "Archive member name for stream input." })),
  },
  { additionalProperties: false },
);

const UnzipSchema: TObject<{ archive: TString; mode: TOptional<TUnion<[TLiteral<"extract">, TLiteral<"list">]>>; directory: TOptional<TString>; overwrite: TOptional<TBoolean>; noOverwrite: TOptional<TBoolean>; }> = Type.Object(
  {
    archive: Type.String({ minLength: 1, description: "ZIP archive to read." }),
    mode: Type.Optional(
      Type.Union([Type.Literal("extract"), Type.Literal("list")], { description: "Operation. Default: extract." }),
    ),
    directory: Type.Optional(Type.String({ description: "Destination directory (`-d`)." })),
    overwrite: Type.Optional(Type.Boolean({ description: "Overwrite existing files (`-o`)." })),
    noOverwrite: Type.Optional(Type.Boolean({ description: "Never overwrite (`-n`)." })),
  },
  { additionalProperties: false },
);

type ZipInput = Static<typeof ZipSchema>;
type UnzipInput = Static<typeof UnzipSchema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
type ArchiveTarget = Awaited<ReturnType<typeof resolveArchiveTarget>>;
type EntryKind = "file" | "directory" | "symlink";

interface Member {
  name: string;
  full: string;
  stats: FileStats;
}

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
 * @param {RunContext} ctx
 * @param {ZipInput} input
 * @param {IO} io
 * @param {ResolvedTarget} archive
 * @returns {Promise<ToolResult>}
 */
async function createFromStream(ctx: RunContext, input: ZipInput, io: IO, archive: ResolvedTarget): Promise<ToolResult> {
  if (input.input === undefined && io.stdin === undefined) {
    throw new FsError("create requires paths, input, or stdin.", "invalid");
  }
  const data: Buffer = await streamData(input, io);
  const name: string | undefined = safeName(input.member ?? "stdin");
  if (name === undefined) throw new FsError("member must not be empty.", "invalid");
  await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);
  const writer: ZipWriter = new ZipWriter();
  const level: number = input.level ?? 6;
  writer.addBuffer(
    data,
    name.split(path.sep).join("/"),
    {
      mtime: new Date(),
      mode: 0o644,
      compress: level !== 0,
      compressionLevel: level,
    },
  );
  writer.end();
  const streamed: Buffer = await collect(writer.outputStream as AsyncIterable<Buffer>);
  await writeOutput(
    archive.full,
    streamed,
    false,
    0o666,
    ctx.signal,
  );
  return textResult("", { archive: input.archive, members: 1 });
}

/**
 * @param {ZipInput} input
 * @param {IO} io
 * @returns {Promise<Buffer>}
 */
async function streamData(input: ZipInput, io: IO): Promise<Buffer> {
  return io.stdin === undefined
    ? Buffer.from(String(input.input), "utf8")
    : await collect(io.stdin);
}

/**
 * @param {RunContext} ctx
 * @param {ZipInput} input
 * @param {string[]} requestedPaths
 * @param {ResolvedTarget} archive
 * @returns {Promise<ToolResult>}
 */
async function createFromPaths(
  ctx: RunContext,
  input: ZipInput,
  requestedPaths: string[],
  archive: ResolvedTarget,
): Promise<ToolResult> {
  const members: Member[] = await collectRequested(ctx, requestedPaths);
  const entries: { target: ResolvedTarget; boundary: string; }[] = await mapLimit(
    members,
    ctx.concurrency,
    async (member: Member) : Promise<{ target: ResolvedTarget; boundary: string; }> => ({
      target: await ctx.sandbox.resolveExisting(member.full, { allowRoot: true }),
      boundary: member.stats.isDirectory() ? member.full : path.dirname(member.full),
    }),
    ctx.signal,
  );
  await ctx.permission.assert([...entries, { target: archive, boundary: outputBoundary(archive.full) }]);

  const writer: ZipWriter = new ZipWriter();
  await addMembers(
    ctx,
    writer,
    members,
    input.level ?? 6,
  );
  writer.end();
  const data: Buffer = await collect(writer.outputStream as AsyncIterable<Buffer>);
  await writeOutput(
    archive.full,
    data,
    false,
    0o666,
    ctx.signal,
  );
  return textResult("", { archive: input.archive, members: members.length });
}

/**
 * @param {RunContext} ctx
 * @param {string[]} requestedPaths
 * @returns {Promise<Member[]>}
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
      await collectMembers(
        target.full,
        base,
        members,
        ctx.concurrency,
        ctx.signal,
      );
    }
  }
  return members;
}

/**
 * @param {RunContext} ctx
 * @param {ZipWriter} writer
 * @param {Member[]} members
 * @param {number} level
 * @returns {Promise<void>}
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
 * @param {ZipWriter} writer
 * @param {Member} member
 */
function addDirectory(writer: ZipWriter, member: Member): void {
  const name: string = member.name.split(path.sep).join("/");
  writer.addEmptyDirectory(`${name}/`, {
    mtime: member.stats.mtime,
    mode: Number(member.stats.mode) & 0o7777,
  });
}

/**
 * @param {ZipWriter} writer
 * @param {Member} member
 * @returns {Promise<void>}
 */
async function addSymlink(writer: ZipWriter, member: Member): Promise<void> {
  const name: string = member.name.split(path.sep).join("/");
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
 * @param {ZipWriter} writer
 * @param {Member} member
 * @param {number} level
 */
function addFile(writer: ZipWriter, member: Member, level: number): void {
  const name: string = member.name.split(path.sep).join("/");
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
    const rootTarget: ResolvedTarget = input.directory === undefined
      ? await resolveOutputTarget(ctx.sandbox, ".")
      : await resolveOutputTarget(ctx.sandbox, input.directory);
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
    throwIfAborted(ctx.signal);
    assertArchiveSymlinkPlan(planned);
    await assertArchivePlan(
      ctx.permission,
      planned,
      { target: rootTarget, boundary: root },
    );
    await fs.mkdir(root, { recursive: true });
    const names: string[] = await writePlanned(
      ctx,
      zip,
      planned,
    );
    await chmodDirectories(ctx, planned);
    zip.file.close();
    return textResult("", { archive: input.archive, members: names });
  },
};

/**
 * @param {RunContext} ctx
 * @param {UnzipInput} input
 * @param {yauzl.Entry[]} entries
 * @returns {ToolResult}
 */
function listEntries(ctx: RunContext, input: UnzipInput, entries: yauzl.Entry[]): ToolResult {
  const names: string[] = [];
  for (const entry of entries) {
    throwIfAborted(ctx.signal);
    names.push(entry.fileName);
  }
  return textResult(names.map((name: string) : string => `${name}\n`).join(""), { archive: input.archive, members: names });
}

/**
 * @param {RunContext} ctx
 * @param {UnzipInput} input
 * @param {ZipContents} zip
 * @param {string} root
 * @returns {Promise<PlannedZipEntry[]>}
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
    const name: string | undefined = safeName(entry.fileName);
    if (name === undefined) continue;
    const kind: EntryKind = entryKind(entry);
    const mode: number = entryMode(entry, kind);
    const target: ArchiveTarget = await resolveArchiveTarget(
      ctx.sandbox,
      root,
      path.join(root, name),
      kind,
    );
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
 * @param {yauzl.ZipFile} file
 * @param {yauzl.Entry} entry
 * @returns {Promise<string>}
 */
async function readLinkname(file: yauzl.ZipFile, entry: yauzl.Entry): Promise<string> {
  const linkname: string = (await collect(await openEntry(file, entry))).toString("utf8");
  assertSafeLinkTarget(linkname);
  return linkname;
}

/**
 * @param {yauzl.Entry} entry
 * @returns {EntryKind}
 */
function entryKind(entry: yauzl.Entry): EntryKind {
  const unixMode: number = entry.externalFileAttributes >>> 16;
  const hasUnixMode: boolean = unixMode !== 0;
  return entry.fileName.endsWith("/")
    ? "directory"
    : hasUnixMode && (unixMode & 0o170000) === 0o120000
      ? "symlink"
      : "file";
}

/**
 * @param {yauzl.Entry} entry
 * @param {EntryKind} kind
 * @returns {number}
 */
function entryMode(entry: yauzl.Entry, kind: EntryKind): number {
  const unixMode: number = entry.externalFileAttributes >>> 16;
  return unixMode !== 0 ? unixMode & 0o7777 : kind === "directory" ? 0o755 : 0o644;
}

/**
 * @param {UnzipInput} input
 * @param {string} full
 * @param {Set<string>} plannedPaths
 * @returns {Promise<boolean>}
 */
async function shouldSkip(input: UnzipInput, full: string, plannedPaths: Set<string>): Promise<boolean> {
  if (input.noOverwrite === true && (plannedPaths.has(full) || (await exists(full)))) return true;
  if (input.overwrite !== true && (await exists(full))) {
    throw new FsError(`File exists: "${full}"`, "exists");
  }
  return false;
}

/**
 * @param {RunContext} ctx
 * @param {ZipContents} zip
 * @param {PlannedZipEntry[]} planned
 * @returns {Promise<string[]>}
 */
async function writePlanned(ctx: RunContext, zip: ZipContents, planned: PlannedZipEntry[]): Promise<string[]> {
  const names: string[] = [];
  for (const item of planned) {
    throwIfAborted(ctx.signal);
    await writePlannedEntry(
      ctx,
      zip,
      item,
    );
    names.push(item.name);
  }
  return names;
}

/**
 * @param {RunContext} ctx
 * @param {ZipContents} zip
 * @param {PlannedZipEntry} item
 * @returns {Promise<void>}
 */
async function writePlannedEntry(ctx: RunContext, zip: ZipContents, item: PlannedZipEntry): Promise<void> {
  if (item.kind === "directory") {
    await fs.mkdir(item.target.full, { recursive: true });
  } else if (item.kind === "symlink") {
    await fs.mkdir(path.dirname(item.target.full), { recursive: true });
    await fs.symlink(String(item.linkname), item.target.full);
  } else {
    const data: Buffer = await collect(await openEntry(zip.file, item.entry));
    await fs.mkdir(path.dirname(item.target.full), { recursive: true });
    const mode: number = safeMode(item.mode);
    await writeOutput(
      item.target.full,
      data,
      false,
      mode,
      ctx.signal,
      mode,
    );
  }
}

/**
 * @param {RunContext} ctx
 * @param {PlannedZipEntry[]} planned
 * @returns {Promise<void>}
 */
async function chmodDirectories(ctx: RunContext, planned: PlannedZipEntry[]): Promise<void> {
  const directories: PlannedZipEntry[] = finalDirectoryPlans(planned);
  for (const item of directories) {
    throwIfAborted(ctx.signal);
    await chmodDirectoryNoFollow(item.target.full, safeDirectoryMode(item.mode));
  }
}

/**
 * @param {string} full
 * @param {string} name
 * @param {Member[]} members
 * @param {number} concurrency
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function collectMembers(
  full: string,
  name: string,
  members: Member[],
  concurrency: number,
  signal: AbortSignal,
): Promise<void> {
  throwIfAborted(signal);
  const walked: WalkEntry[] = await walkAll(full, {
    recursive: true,
    includeHidden: true,
    concurrency,
    signal,
  });
  for (const entry of walked) {
    const relative: string = path.relative(full, entry.path).split(path.sep).join("/");
    members.push({
      name: `${name}/${relative}`,
      full: entry.path,
      stats: entry.stats,
    });
  }
}

interface ZipContents {
  file: yauzl.ZipFile;
  entries: yauzl.Entry[];
}

/**
 * @param {Buffer} buffer
 * @returns {Promise<ZipContents>}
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
 * @param {yauzl.ZipFile} file
 * @param {yauzl.Entry} entry
 * @returns {Promise<AsyncIterable<Buffer>>}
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

/**
 * @param {string} name
 * @returns {string | undefined}
 */
function safeName(name: string): string | undefined {
  if (name.includes("\0") || path.isAbsolute(name)) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const parts: string[] = name.split("/").filter((part: string) : boolean => part.length > 0);
  if (parts.includes("..")) throw new FsError(`Blocked archive path: ${name}`, "archive");
  return parts.length === 0 ? undefined : parts.join(path.sep);
}

/**
 * @param {string} target
 * @returns {Promise<boolean>}
 */
async function exists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}
