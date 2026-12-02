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
import { gzip as gzipBuffer, gunzip as gunzipBuffer } from "node:zlib";
import { promisify } from "node:util";
import type { InputType, ZlibOptions } from "node:zlib";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import {
  archiveSourceName,
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
} from "../core/safe-output.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { collect } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";

const gzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<Buffer> = promisify(gzipBuffer);
const gunzipAsync: (buffer: InputType, options?: ZlibOptions) => Promise<Buffer> = promisify(gunzipBuffer);

const Schema = Type.Object(
  {
    mode: archiveModeField("Tar operation (`-c`, `-x`, `-t`)."),
    archive: archivePathField("Archive path (`-f`)."),
    paths: archiveListField("Members to create, or paths to list/extract."),
    directory: archiveTextField("Working directory (`-C`)."),
    gzip: Type.Optional(Type.Boolean({ description: "Use gzip compression (`-z`). Inferred from .gz/.tgz." })),
    stripComponents: Type.Optional(Type.Integer({ minimum: 0, description: "Strip leading path components (`--strip-components`)." })),
    exclude: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Exclude globs." })),
    verbose: archiveVerboseField("List processed members (`-v`)."),
    input: archiveTextField("Text data to archive when paths are omitted."),
    member: archiveTextField("Archive member name for stream input."),
  },
  { additionalProperties: false },
);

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
 * @param ctx -
 * @param input -
 * @returns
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
 * @param ctx -
 * @param input -
 * @param io -
 * @param plan -
 * @returns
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
 * @param ctx -
 * @param input -
 * @param io -
 * @param plan -
 * @returns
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
 * @param name -
 * @param size -
 * @returns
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
 * @param fields -
 * @returns
 */
function tarHeader(fields: {
  readonly name: string;
  readonly size: number;
  readonly mode: number;
  readonly mtime: Date;
  readonly type: "file" | "directory" | "symlink";
  readonly linkname: string;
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

/**
 * @param ctx -
 * @param input -
 * @param plan -
 * @returns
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
  await assertArchiveSourcePermissions(ctx, members, plan.archive);
  const pack: tar.Pack = tar.pack();
  const names: string[] = await appendMembers(pack, members);
  await finalizedArchive(ctx, plan, pack);
  return archiveResult(input.archive, names, input.verbose === true);
}

/**
 * @param ctx -
 * @param requestedPaths -
 * @param createBase -
 * @param excludes -
 * @returns
 */
async function collectRequested(
  ctx: RunContext,
  requestedPaths: string[],
  createBase: string,
  excludes: picomatch.Matcher | undefined,
): Promise<Member[]> {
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
}

/**
 * @param full -
 * @param member -
 * @param directory -
 * @param excludes -
 * @param excludedDirs -
 * @returns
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

/**
 * @param pack -
 * @param members -
 * @returns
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
 * @param member -
 * @returns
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
 * @param pack -
 * @param useGzip -
 * @returns
 */
async function finalizePack(pack: tar.Pack, useGzip: boolean): Promise<Buffer> {
  const buffer: Buffer = await collect(pack as AsyncIterable<Buffer>);
  return useGzip ? gzipAsync(buffer) : buffer;
}

/**
 * @param ctx -
 * @param plan -
 * @param pack -
 * @returns
 */
async function finalizedArchive(ctx: RunContext, plan: ArchivePlan, pack: tar.Pack): Promise<void> {
  pack.finalize();
  await writeArchiveOutput(ctx, plan.archive.full, await finalizePack(pack, plan.useGzip));
}

/**
 * @param full -
 * @param useGzip -
 * @returns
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
 * @param ctx -
 * @param input -
 * @param buffer -
 * @returns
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
  return archiveResult(input.archive, names, true);
}

/**
 * @param ctx -
 * @param input -
 * @param buffer -
 * @returns
 */
async function extractArchive(ctx: RunContext, input: Input, buffer: Buffer): Promise<ToolResult> {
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
    root: destTarget,
    plan: (item: PlannedEntry) : Promise<PlannedEntry> => Promise.resolve(item),
    write: async (item: PlannedEntry) : Promise<void> => {
      await materializeArchiveEntry(ctx, {
        target: item.target,
        kind: item.kind,
        mode: item.header.mode,
        data: item.data,
        linkname: item.header.linkname,
      });
    },
    nameOf: (item: PlannedEntry) : string => item.name,
    modeOf: (item: PlannedEntry) : number => item.header.mode,
    prepare: async () : Promise<void> => ensureDirectory(ctx, destRoot),
  });
  return archiveResult(input.archive, names);
}

/**
 * @param ctx -
 * @param buffer -
 * @param input -
 * @param destRoot -
 * @returns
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

/**
 * @param header -
 * @returns
 */
function entryKind(header: tar.Header): "file" | "directory" | "symlink" {
  return header.type === "directory"
    ? "directory"
    : header.type === "symlink"
      ? "symlink"
      : "file";
}

/**
 * @param ctx -
 * @param destRoot -
 * @returns
 */
async function ensureDirectory(ctx: RunContext, destRoot: string): Promise<void> {
  await ctx.sandbox.lstat(destRoot).catch(async () : Promise<void> => {
    await fs.mkdir(destRoot, { recursive: true });
  });
}
