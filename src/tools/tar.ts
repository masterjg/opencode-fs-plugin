import * as tar from "tar-stream";
import { archiveModeField } from "../core/schema-fields.js";
import picomatch from "picomatch";
import { Type, type Static } from "@sinclair/typebox";
import {
  archiveListField,
  archiveName,
  archivePathField,
  archiveResult,
  archiveTextField,
  archiveVerboseField,
  assertArchiveSourcePermissions,
  closedObject,
  extractionRoot,
  materializeArchiveEntry,
  planArchiveTarget,
  requireToolInput,
  resolveArchiveInput,
  runArchiveExtraction,
  safeMemberPath,
  walkArchiveMembers,
  writeArchiveOutput,
  type SourceMember,
} from "../core/archive-util.js";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import { gzip as gzipBuffer, gunzip as gunzipBuffer } from "node:zlib";
import { promisify } from "node:util";
import type { InputType, ZlibOptions } from "node:zlib";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import {
  archiveSourceName,
  outputBoundary,
  throwIfAborted,
} from "../core/safe-output.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";

const gzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<Buffer> = promisify(gzipBuffer);
const gunzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<Buffer> = promisify(gunzipBuffer);

const tarSchemaFields = {
  paths: archiveListField("Members to create, or paths to list/extract."),
  exclude: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Exclude globs." })),
  archive: archivePathField("Archive path (`-f`)."),
  gzip: Type.Optional(Type.Boolean({ description: "Use gzip compression (`-z`). Inferred from .gz/.tgz." })),
  mode: archiveModeField("Tar operation (`-c`, `-x`, `-t`)."),
  verbose: archiveVerboseField("List processed members (`-v`)."),
  stripComponents: Type.Optional(Type.Integer({ minimum: 0, description: "Strip leading path components (`--strip-components`)." })),
  directory: archiveTextField("Working directory (`-C`)."),
  member: archiveTextField("Archive member name for stream input."),
  input: archiveTextField("Text data to archive when paths are omitted."),
};

const Schema = closedObject(tarSchemaFields);

type Input = Static<typeof Schema>;

type Member = SourceMember;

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

/**
 * Executes one tar request.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @param io - Tool IO for stream create.
 * @returns The tool result.
 */
const runTar = async (ctx: RunContext, input: Input, io: IO): Promise<ToolResult> => {
  const plan: ArchivePlan = await prepareArchive(ctx, input);
  if (input.mode === "create") {
    return createArchive(ctx, input, io, plan);
  }
  const buffer: Buffer = await readArchive(plan.archive.full, plan.useGzip);
  if (input.mode === "list") {
    return listArchive(ctx, input, buffer);
  }
  return extractArchive(ctx, input, buffer);
};

export const tarTool: ToolSpec<Input> = {
  schema: Schema,
  pipeable: "sink",
  name: "tar",
  description:
    "Create, list or extract tar archives with common `tar` semantics (`-c`, `-x`, `-t`, `-f`, " +
    "`-z`, `-C`, `--strip-components`, `--exclude`). Create accepts `input`/`member` stream data " +
    "and can consume pipe stdin; extraction rejects path escapes.",
  run: runTar,
  mutates: true,
};

/** Resolves the archive target and compression settings for a request.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @returns The archive plan.
 */
const prepareArchive = async (ctx: RunContext, input: Input): Promise<ArchivePlan> => {
  const archive: ResolvedTarget = await resolveArchiveInput(ctx, input.mode, input.archive);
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
};

/**
 * Dispatches archive creation from stream input or filesystem paths.
 * The selected branch writes a complete archive.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @param io - Tool IO for stream input.
 * @param plan - Resolved archive plan.
 * @returns The tool result.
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

/** Creates a one-member archive from inline text or piped stdin.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @param io - Tool IO carrying stdin.
 * @param plan - Resolved archive plan.
 * @returns The tool result.
 * @remarks The default member name is `stdin`.
 */
async function createFromStream(ctx: RunContext, input: Input, io: IO, plan: ArchivePlan): Promise<ToolResult> {
  const data: Buffer = await requireToolInput(input, io);
  const name: string | undefined = safeMemberPath(input.member ?? "stdin", 0);
  if (name === undefined) throw new FsError("member must not be empty.", "invalid");
  await ctx.permission.assert([{ target: plan.archive, boundary: outputBoundary(plan.archive.full) }]);
  const pack: tar.Pack = tar.pack();
  const header: tar.Header = streamHeader(name, data.length);
  pack.entry(header, data);
  await finalizedArchive(ctx, plan, pack);
  return textResult(input.verbose === true ? `${header.name}\n` : "", {
    archive: input.archive,
    members: [header.name],
  });
}

/**
 * Builds the tar header for a stream-created member.
 *
 * @param name - Archive member name.
 * @param size - Payload size.
 * @returns The tar header.
 */
function streamHeader(name: string, size: number): tar.Header {
  return tarHeader({
    name: archiveName(name),
    size,
    mode: 0o644,
    mtime: new Date(),
    type: "file",
    linkname: "",
    uid: 0,
    gid: 0,
  });
}

/**
 * Adds the default user, group, and device fields to a tar header.
 *
 * @param fields - Required header fields.
 * @returns The complete tar header.
 */
function tarHeader(fields: {
  readonly name: string;
  readonly mode: number;
  readonly size: number;
  readonly linkname: string;
  readonly type: "file" | "directory" | "symlink";
  readonly mtime: Date;
  readonly uid: number;
  readonly gid: number;
}): tar.Header {
  return {
    ...fields,
    uname: "",
    gname: "",
    devmajor: 0,
    devminor: 0,
  };
}

/** Creates an archive from the requested filesystem paths.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @param plan - Resolved archive plan.
 * @returns The tool result.
 */
const createFromPaths = async (ctx: RunContext, input: Input, plan: ArchivePlan): Promise<ToolResult> => {
  const createBase: string = input.directory === undefined
    ? ctx.sandbox.root
    : (await ctx.sandbox.resolveFollow(input.directory)).full;
  const members: Member[] = await collectRequested(
    ctx,
    input.paths as string[],
    createBase,
    plan.excludes,
  );
  await assertArchiveSourcePermissions(ctx, members, plan.archive);
  const pack: tar.Pack = tar.pack();
  const names: string[] = await appendMembers(pack, members);
  await finalizedArchive(ctx, plan, pack);
  return archiveResult(input.archive, names, input.verbose === true);
};

/** Collects requested paths and their directory descendants as members.
 *
 * @param ctx - Run context.
 * @param requestedPaths - Requested source paths.
 * @param createBase - Base used for archive member names.
 * @param excludes - Optional exclude matcher.
 * @returns Collected members in walk order.
 */
const collectRequested = async (
  ctx: RunContext,
  requestedPaths: string[],
  createBase: string,
  excludes: picomatch.Matcher | undefined,
): Promise<Member[]> => {
  const members: Member[] = [];
  const excludedDirs: string[] = [];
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
      members.push(...await walkArchiveMembers(target.full, name, {
        concurrency: ctx.concurrency,
        signal: ctx.signal,
        include: (entry, member) : boolean => keepMember(entry.path, member, entry.stats.isDirectory(), excludes, excludedDirs),
      }));
    }
  }
  return members;
};

/** Decides whether one walked entry survives the exclude filter.
 *
 * @param full - Absolute source path.
 * @param member - Archive member name.
 * @param directory - Whether the entry is a directory.
 * @param excludes - Optional exclude matcher.
 * @param excludedDirs - Excluded directories already seen.
 * @returns Whether to include the entry.
 */
function keepMember(
  full: string,
  member: string,
  directory: boolean,
  excludes: picomatch.Matcher | undefined,
  excludedDirs: string[],
): boolean {
  if (excludedDirs.some((dir: string) : boolean => full === dir || full.startsWith(dir + path.sep))) return false;
  if (excludes?.(member) !== true) return true;
  if (directory) excludedDirs.push(full);
  return false;
}

/** Appends every collected member to a tar pack.
 *
 * @param pack - Tar pack being written.
 * @param members - Members to append.
 * @returns Member names in append order.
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

/** Builds a tar header from one filesystem member.
 *
 * @param member - Source member.
 * @returns The tar header.
 */
async function memberHeader(member: Member): Promise<tar.Header> {
  return tarHeader({
    name: archiveName(member.name),
    size: member.stats.isFile() ? Number(member.stats.size) : 0,
    mode: Number(member.stats.mode) & 0o7777,
    mtime: member.stats.mtime,
    type: member.stats.isDirectory() ? "directory" : member.stats.isSymbolicLink() ? "symlink" : "file",
    linkname: member.stats.isSymbolicLink() ? await fs.readlink(member.full) : "",
    uid: Number(member.stats.uid),
    gid: Number(member.stats.gid),
  });
}

/**
 * Collects a finalized tar pack and optionally compresses it.
 *
 * @param pack - Finalized tar pack.
 * @param useGzip - Whether to gzip the collected bytes.
 * @returns Archive bytes.
 */
async function finalizePack(pack: tar.Pack, useGzip: boolean): Promise<Buffer> {
  const buffer: Buffer = await collect(pack as AsyncIterable<Buffer>);
  return useGzip ? gzipAsync(buffer) : buffer;
}

/** Finalizes a pack and writes it to the archive target.
 *
 * @param ctx - Run context.
 * @param plan - Resolved archive plan.
 * @param pack - Tar pack being written.
 * @returns Nothing.
 */
async function finalizedArchive(ctx: RunContext, plan: ArchivePlan, pack: tar.Pack): Promise<void> {
  pack.finalize();
  await writeArchiveOutput(ctx, plan.archive.full, await finalizePack(pack, plan.useGzip));
}

/** Reads an archive and decompresses it when it is gzip-compressed.
 *
 * @param full - Archive path.
 * @param useGzip - Whether to gunzip the bytes.
 * @returns Archive bytes.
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

/** Lists the entry names stored in an archive.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @param buffer - Archive bytes.
 * @returns The listing result.
 */
const listArchive = async (ctx: RunContext, input: Input, buffer: Buffer): Promise<ToolResult> => {
  const names: string[] = [];
  const extract: tar.Extract = tar.extract();
  extract.end(buffer);
  for await (const entry of extract) {
    throwIfAborted(ctx.signal);
    const header: tar.Header = entry.header;
    names.push(header.name);
    await collect(entry as AsyncIterable<Buffer>);
  }
  return archiveResult(input.archive, names, true);
};

/**
 * Extracts and materializes every entry of an archive.
 * Destinations are planned before the first write.
 *
 * @param ctx - Run context.
 * @param input - Validated tar input.
 * @param buffer - Archive bytes.
 * @returns The extraction result.
 */
const extractArchive = async (ctx: RunContext, input: Input, buffer: Buffer): Promise<ToolResult> => {
  const destTarget: ResolvedTarget = await extractionRoot(ctx, input.directory);
  const destRoot: string = destTarget.full;
  const planned: PlannedEntry[] = await planEntries(
    ctx,
    buffer,
    input,
    destRoot,
  );
  const names: string[] = await runArchiveExtraction(ctx, {
    sources: planned,
    write: async (item: PlannedEntry) : Promise<void> => {
      await materializeArchiveEntry(ctx, {
        mode: item.header.mode,
        target: item.target,
        kind: item.kind,
        data: item.data,
        linkname: item.header.linkname,
      });
    },
    plan: (item: PlannedEntry) : Promise<PlannedEntry> => Promise.resolve(item),
    root: destTarget,
    modeOf: (item: PlannedEntry) : number => item.header.mode,
    nameOf: (item: PlannedEntry) : string => item.name,
    prepare: async () : Promise<void> => ensureDirectory(ctx, destRoot),
  });
  return archiveResult(input.archive, names);
};

/** Parses entries and resolves each destination before any write happens.
 *
 * @param ctx - Run context.
 * @param buffer - Archive bytes.
 * @param input - Validated tar input.
 * @param destRoot - Extraction root path.
 * @returns Planned entries in archive order.
 * @remarks Entry data streams through tar-stream as it is parsed.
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
  const entries: tar.Extract = extract;
  for await (const entry of entries) {
    throwIfAborted(ctx.signal);
    const name: string | undefined = safeMemberPath(entry.header.name, input.stripComponents ?? 0);
    const data: Buffer = await collect(entry as AsyncIterable<Buffer>);
    if (name === undefined) continue;
    const kind: "file" | "directory" | "symlink" = entryKind(entry.header);
    const target: ResolvedTarget = await planArchiveTarget(
      ctx,
      destRoot,
      name,
      kind,
      entry.header.linkname,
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

/** Maps a tar header type to an extraction entry kind.
 *
 * @param header - Tar header.
 * @returns The entry kind.
 */
function entryKind(header: tar.Header): "file" | "directory" | "symlink" {
  return header.type === "directory"
    ? "directory"
    : header.type === "symlink"
      ? "symlink"
      : "file";
}

/** Creates the extraction root when it does not exist yet.
 *
 * @param ctx - Run context.
 * @param destRoot - Extraction root path.
 * @returns Nothing.
 */
const ensureDirectory = async (ctx: RunContext, destRoot: string): Promise<void> => {
  await ctx.sandbox.lstat(destRoot).catch(async () : Promise<void> => {
    await fs.mkdir(destRoot, { recursive: true });
  });
};
