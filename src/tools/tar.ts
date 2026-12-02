import * as tar from "tar-stream";
import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { gzip as gzipBuffer, gunzip as gunzipBuffer } from "node:zlib";
import { promisify } from "node:util";
import type { InputType, ZlibOptions } from "node:zlib";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { walkAll } from "../core/fsutil.js";
import { mapLimit } from "../core/parallel.js";
import {
  archiveSourceName,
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
import type { ResolvedTarget } from "../core/sandbox.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { WalkEntry } from "../core/fsutil.js";

const gzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<Buffer> = promisify(gzipBuffer);
const gunzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<Buffer> = promisify(gunzipBuffer);

const Schema: TObject<{ mode: TUnion<[
  TLiteral<"create">,
  TLiteral<"extract">,
  TLiteral<"list">,
]>; archive: TString; paths: TOptional<TArray<TString>>; directory: TOptional<TString>; gzip: TOptional<TBoolean>; stripComponents: TOptional<TInteger>; exclude: TOptional<TArray<TString>>; verbose: TOptional<TBoolean>; input: TOptional<TString>; member: TOptional<TString>; }> = Type.Object(
  {
    mode: Type.Union([
      Type.Literal("create"),
      Type.Literal("extract"),
      Type.Literal("list"),
    ], {
      description: "Tar operation (`-c`, `-x`, `-t`).",
    }),
    archive: Type.String({ minLength: 1, description: "Archive path (`-f`)." }),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Members to create, or paths to list/extract." })),
    directory: Type.Optional(Type.String({ description: "Working directory (`-C`)." })),
    gzip: Type.Optional(Type.Boolean({ description: "Use gzip compression (`-z`). Inferred from .gz/.tgz." })),
    stripComponents: Type.Optional(Type.Integer({ minimum: 0, description: "Strip leading path components (`--strip-components`)." })),
    exclude: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Exclude globs." })),
    verbose: Type.Optional(Type.Boolean({ description: "List processed members (`-v`)." })),
    input: Type.Optional(Type.String({ description: "Text data to archive when paths are omitted." })),
    member: Type.Optional(Type.String({ description: "Archive member name for stream input." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

interface Member {
  name: string;
  full: string;
  stats: FileStats;
}

interface PlannedEntry {
  header: tar.Header;
  data: Buffer;
  name: string;
  kind: "file" | "directory" | "symlink";
  target: ResolvedTarget;
}

interface ArchivePlan {
  archive: ResolvedTarget;
  useGzip: boolean;
  excludes: picomatch.Matcher | undefined;
}

export const tarTool: ToolSpec<Input> = {
  name: "tar",
  description:
    "Create, list or extract tar archives with common `tar` semantics (`-c`, `-x`, `-t`, `-f`, " +
    "`-z`, `-C`, `--strip-components`, `--exclude`). Create accepts `input`/`member` stream data " +
    "and can consume pipe stdin; extraction rejects path escapes.",
  schema: Schema,
  pipeable: "sink",
  mutates: true,
  async run(ctx: RunContext, input: { directory?: string; input?: string; paths?: string[]; member?: string; verbose?: boolean; exclude?: string[]; gzip?: boolean; stripComponents?: number; archive: string; mode: "list" | "create" | "extract"; }, io: IO) : Promise<ToolResult> {
    const plan: ArchivePlan = await prepareArchive(ctx, input);
    if (input.mode === "create") {
      return createArchive(
        ctx,
        input,
        io,
        plan,
      );
    }
    const buffer: Buffer = await readArchive(plan.archive.full, plan.useGzip);
    return input.mode === "list"
      ? listArchive(
        ctx,
        input,
        buffer,
      )
      : extractArchive(
        ctx,
        input,
        buffer,
      );
  },
};

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @returns {Promise<ArchivePlan>}
 */
async function prepareArchive(ctx: RunContext, input: Input): Promise<ArchivePlan> {
  const archive: ResolvedTarget = input.mode === "create"
    ? await resolveOutputTarget(ctx.sandbox, input.archive)
    : await ctx.sandbox.resolveFollow(input.archive);
  const useGzip: boolean = input.gzip ?? /\.(?:tgz|tar\.gz)$/i.test(input.archive);
  const excludes: picomatch.Matcher | undefined = input.exclude === undefined ? undefined : picomatch(input.exclude, { dot: true, basename: true });
  if (input.mode !== "create") {
    await ctx.permission.assert([{ target: archive, boundary: outputBoundary(archive.full) }]);
  }
  return {
    archive,
    useGzip,
    excludes,
  };
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {IO} io
 * @param {ArchivePlan} plan
 * @returns {Promise<ToolResult>}
 */
async function createArchive(ctx: RunContext, input: Input, io: IO, plan: ArchivePlan): Promise<ToolResult> {
  if (input.paths === undefined || input.paths.length === 0) {
    return createFromStream(
      ctx,
      input,
      io,
      plan,
    );
  }
  return createFromPaths(
    ctx,
    input,
    plan,
  );
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {IO} io
 * @param {ArchivePlan} plan
 * @returns {Promise<ToolResult>}
 */
async function createFromStream(ctx: RunContext, input: Input, io: IO, plan: ArchivePlan): Promise<ToolResult> {
  if (input.input === undefined && io.stdin === undefined) {
    throw new FsError("create requires paths, input, or stdin.", "invalid");
  }
  const data: Buffer = await streamData(input, io);
  const name: string | undefined = safeMember(input.member ?? "stdin", 0);
  if (name === undefined) throw new FsError("member must not be empty.", "invalid");
  await ctx.permission.assert([{ target: plan.archive, boundary: outputBoundary(plan.archive.full) }]);
  const pack: tar.Pack = tar.pack();
  const header: tar.Header = streamHeader(name, data.length);
  pack.entry(header, data);
  pack.finalize();
  const buffer: Buffer = await finalizePack(pack, plan.useGzip);
  await writeOutput(
    plan.archive.full,
    buffer,
    false,
    0o666,
    ctx.signal,
  );
  return textResult(input.verbose === true ? `${header.name}\n` : "", {
    archive: input.archive,
    members: [header.name],
  });
}

/**
 * @param {Input} input
 * @param {IO} io
 * @returns {Promise<Buffer>}
 */
async function streamData(input: Input, io: IO): Promise<Buffer> {
  return io.stdin === undefined
    ? Buffer.from(String(input.input), "utf8")
    : await collect(io.stdin);
}

/**
 * @param {string} name
 * @param {number} size
 * @returns {tar.Header}
 */
function streamHeader(name: string, size: number): tar.Header {
  return {
    name: name.split(path.sep).join("/"),
    size,
    mode: 0o644,
    mtime: new Date(),
    type: "file",
    linkname: "",
    uid: 0,
    gid: 0,
    uname: "",
    gname: "",
    devmajor: 0,
    devminor: 0,
  };
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {ArchivePlan} plan
 * @returns {Promise<ToolResult>}
 */
async function createFromPaths(ctx: RunContext, input: Input, plan: ArchivePlan): Promise<ToolResult> {
  const createBase: string = input.directory === undefined
    ? ctx.sandbox.root
    : (await ctx.sandbox.resolveFollow(input.directory)).full;
  const members: Member[] = await collectRequested(
    ctx,
    input.paths as string[],
    createBase,
    plan.excludes,
  );
  const entries: { target: ResolvedTarget; boundary: string; }[] = await mapLimit(
    members,
    ctx.concurrency,
    async (member: Member) : Promise<{ target: ResolvedTarget; boundary: string; }> => ({
      target: await ctx.sandbox.resolveExisting(member.full, { allowRoot: true }),
      boundary: member.stats.isDirectory() ? member.full : path.dirname(member.full),
    }),
    ctx.signal,
  );
  await ctx.permission.assert([...entries, { target: plan.archive, boundary: outputBoundary(plan.archive.full) }]);
  const pack: tar.Pack = tar.pack();
  const names: string[] = await appendMembers(pack, members);
  pack.finalize();
  const buffer: Buffer = await finalizePack(pack, plan.useGzip);
  await writeOutput(
    plan.archive.full,
    buffer,
    false,
    0o666,
    ctx.signal,
  );
  return textResult(input.verbose === true ? names.map((name: string) : string => `${name}\n`).join("") : "", {
    archive: input.archive,
    members: names,
  });
}

/**
 * @param {RunContext} ctx
 * @param {string[]} requestedPaths
 * @param {string} createBase
 * @param {picomatch.Matcher | undefined} excludes
 * @returns {Promise<Member[]>}
 */
async function collectRequested(
  ctx: RunContext,
  requestedPaths: string[],
  createBase: string,
  excludes: picomatch.Matcher | undefined,
): Promise<Member[]> {
  const members: Member[] = [];
  for (const requested of requestedPaths) {
    throwIfAborted(ctx.signal);
    const source: string = path.isAbsolute(requested) ? requested : path.join(createBase, requested);
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(source, { allowRoot: true });
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, requested);
    const name: string = archiveSourceName(
      requested,
      target.full,
      createBase,
      ctx.sandbox.root,
    );
    members.push({
      name,
      full: target.full,
      stats,
    });
    if (stats.isDirectory()) {
      await collectMembers(
        target.full,
        name,
        members,
        excludes,
        ctx.concurrency,
        ctx.signal,
      );
    }
  }
  return members;
}

/**
 * @param {tar.Pack} pack
 * @param {Member[]} members
 * @returns {Promise<string[]>}
 */
async function appendMembers(pack: tar.Pack, members: Member[]): Promise<string[]> {
  const names: string[] = [];
  for (const member of members) {
    const header: tar.Header = await memberHeader(member);
    if (member.stats.isFile()) {
      pack.entry(header, await fs.readFile(member.full));
    } else {
      pack.entry(header);
    }
    names.push(header.name);
  }
  return names;
}

/**
 * @param {Member} member
 * @returns {Promise<tar.Header>}
 */
async function memberHeader(member: Member): Promise<tar.Header> {
  return {
    name: member.name.split(path.sep).join("/"),
    size: member.stats.isFile() ? Number(member.stats.size) : 0,
    mode: Number(member.stats.mode) & 0o7777,
    mtime: member.stats.mtime,
    type: member.stats.isDirectory() ? "directory" : member.stats.isSymbolicLink() ? "symlink" : "file",
    linkname: member.stats.isSymbolicLink() ? await fs.readlink(member.full) : "",
    uid: Number(member.stats.uid),
    gid: Number(member.stats.gid),
    uname: "",
    gname: "",
    devmajor: 0,
    devminor: 0,
  };
}

/**
 * @param {tar.Pack} pack
 * @param {boolean} useGzip
 * @returns {Promise<Buffer>}
 */
async function finalizePack(pack: tar.Pack, useGzip: boolean): Promise<Buffer> {
  const buffer: Buffer = await collect(pack as AsyncIterable<Buffer>);
  return useGzip ? gzipAsync(buffer) : buffer;
}

/**
 * @param {string} full
 * @param {boolean} useGzip
 * @returns {Promise<Buffer>}
 */
async function readArchive(full: string, useGzip: boolean): Promise<Buffer> {
  const raw: Buffer = await fs.readFile(full).catch((error: unknown) : never => {
    throw fromErrno(error);
  });
  const buffer: Buffer = useGzip ? await gunzipAsync(raw).catch((error: unknown) : never => {
    throw fromErrno(error);
  }) : raw;
  return buffer;
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {Buffer} buffer
 * @returns {Promise<ToolResult>}
 */
async function listArchive(ctx: RunContext, input: Input, buffer: Buffer): Promise<ToolResult> {
  const names: string[] = [];
  const extract: tar.Extract = tar.extract();
  extract.end(buffer);
  for await (const entry of extract) {
    throwIfAborted(ctx.signal);
    names.push(entry.header.name);
    await collect(entry as AsyncIterable<Buffer>);
  }
  return textResult(names.map((name: string) : string => `${name}\n`).join(""), { archive: input.archive, members: names });
}

/**
 * @param {RunContext} ctx
 * @param {Input} input
 * @param {Buffer} buffer
 * @returns {Promise<ToolResult>}
 */
async function extractArchive(ctx: RunContext, input: Input, buffer: Buffer): Promise<ToolResult> {
  const destTarget: ResolvedTarget = input.directory === undefined
    ? await resolveOutputTarget(ctx.sandbox, ".")
    : await resolveOutputTarget(ctx.sandbox, input.directory);
  const destRoot: string = destTarget.full;
  const planned: PlannedEntry[] = await planEntries(
    ctx,
    buffer,
    input,
    destRoot,
  );
  throwIfAborted(ctx.signal);
  assertArchiveSymlinkPlan(planned);
  await assertArchivePlan(
    ctx.permission,
    planned,
    { target: destTarget, boundary: destRoot },
  );
  await ensureDirectory(ctx, destRoot);
  const names: string[] = await writePlanned(ctx, planned);
  await chmodDirectories(ctx, planned);
  return textResult("", { archive: input.archive, members: names });
}

/**
 * @param {RunContext} ctx
 * @param {Buffer} buffer
 * @param {Input} input
 * @param {string} destRoot
 * @returns {Promise<PlannedEntry[]>}
 */
async function planEntries(
  ctx: RunContext,
  buffer: Buffer,
  input: Input,
  destRoot: string,
): Promise<PlannedEntry[]> {
  const planned: PlannedEntry[] = [];
  const extract: tar.Extract = tar.extract();
  extract.end(buffer);
  for await (const entry of extract) {
    throwIfAborted(ctx.signal);
    const name: string | undefined = safeMember(entry.header.name, input.stripComponents ?? 0);
    const data: Buffer = await collect(entry as AsyncIterable<Buffer>);
    if (name === undefined) continue;
    const kind: "file" | "directory" | "symlink" = entryKind(entry.header);
    if (kind === "symlink") assertSafeLinkTarget(entry.header.linkname);
    const target: ResolvedTarget = await resolveArchiveTarget(
      ctx.sandbox,
      destRoot,
      path.join(destRoot, name),
      kind,
    );
    planned.push({
      header: entry.header,
      data,
      name,
      kind,
      target,
    });
  }
  return planned;
}

/**
 * @param {tar.Header} header
 * @returns {"directory" | "file" | "symlink"}
 */
function entryKind(header: tar.Header): "file" | "directory" | "symlink" {
  return header.type === "directory"
    ? "directory"
    : header.type === "symlink"
      ? "symlink"
      : "file";
}

/**
 * @param {RunContext} ctx
 * @param {string} destRoot
 * @returns {Promise<void>}
 */
async function ensureDirectory(ctx: RunContext, destRoot: string): Promise<void> {
  await ctx.sandbox.lstat(destRoot).catch(async () : Promise<void> => {
    await fs.mkdir(destRoot, { recursive: true });
  });
}

/**
 * @param {RunContext} ctx
 * @param {PlannedEntry[]} planned
 * @returns {Promise<string[]>}
 */
async function writePlanned(ctx: RunContext, planned: PlannedEntry[]): Promise<string[]> {
  const names: string[] = [];
  for (const item of planned) {
    throwIfAborted(ctx.signal);
    await writePlannedEntry(ctx, item);
    names.push(item.name);
  }
  return names;
}

/**
 * @param {RunContext} ctx
 * @param {PlannedEntry} item
 * @returns {Promise<void>}
 */
async function writePlannedEntry(ctx: RunContext, item: PlannedEntry): Promise<void> {
  if (item.kind === "directory") {
    await fs.mkdir(item.target.full, { recursive: true });
  } else if (item.kind === "symlink") {
    await fs.mkdir(path.dirname(item.target.full), { recursive: true });
    await fs.symlink(item.header.linkname, item.target.full);
  } else {
    await fs.mkdir(path.dirname(item.target.full), { recursive: true });
    const mode: number = safeMode(item.header.mode);
    await writeOutput(
      item.target.full,
      item.data,
      false,
      mode,
      ctx.signal,
      mode,
    );
  }
}

/**
 * @param {RunContext} ctx
 * @param {PlannedEntry[]} planned
 * @returns {Promise<void>}
 */
async function chmodDirectories(ctx: RunContext, planned: PlannedEntry[]): Promise<void> {
  const directories: PlannedEntry[] = finalDirectoryPlans(planned);
  for (const item of directories) {
    throwIfAborted(ctx.signal);
    await chmodDirectoryNoFollow(
      item.target.full,
      safeDirectoryMode(item.header.mode),
    );
  }
}

/**
 * @param {string} full
 * @param {string} name
 * @param {Member[]} members
 * @param {((value: string) => boolean) | undefined} excludes
 * @param {number} concurrency
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function collectMembers(
  full: string,
  name: string,
  members: Member[],
  excludes: ((value: string) => boolean) | undefined,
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
  const excludedDirs: string[] = [];
  for (const entry of walked) {
    if (excludedDirs.some((dir: string) : boolean => entry.path === dir || entry.path.startsWith(dir + path.sep))) {
      continue;
    }
    const relative: string = path.relative(full, entry.path).split(path.sep).join("/");
    const member: string = `${name}/${relative}`;
    if (excludes?.(member) === true) {
      if (entry.stats.isDirectory()) excludedDirs.push(entry.path);
      continue;
    }
    members.push({
      name: member,
      full: entry.path,
      stats: entry.stats,
    });
  }
}

/**
 * @param {string} name
 * @param {number} strip
 * @returns {string | undefined}
 */
function safeMember(name: string, strip: number): string | undefined {
  if (name.includes("\0") || path.isAbsolute(name)) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const parts: string[] = name.split("/").filter((part: string) : boolean => part.length > 0);
  if (parts.includes("..")) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const stripped: string[] = parts.slice(strip);
  return stripped.length === 0 ? undefined : stripped.join(path.sep);
}
