import * as path from "node:path";
import { Type } from "@sinclair/typebox";
import type { TArray, TBoolean, TOptional, TString } from "@sinclair/typebox";
import { FsError, fromErrno } from "./errors.js";
import { walkAll, type WalkEntry } from "./fsutil.js";
import { mapLimit } from "./parallel.js";
import { fs } from "./runtime.js";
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
  type ArchiveEntryKind,
} from "./safe-output.js";
import type { ResolvedTarget } from "./sandbox.js";
import { collect } from "./stream.js";
import { textResult, type IO, type RunContext, type ToolResult } from "./types.js";

/** One archive member: name, mode, ownership, mtime, and payload. */
export interface ArchiveMember {
  readonly name: string;
  readonly mode: number;
  readonly uid: number;
  readonly gid: number;
  readonly mtime: number;
  readonly data: Buffer;
}

/** Stats returned for one filesystem source member. */
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

/** A filesystem source selected for archive creation. */
export interface SourceMember {
  name: string;
  full: string;
  stats: FileStats;
}

/** Options for collecting a directory's descendants as source members. */
export interface ArchiveWalkOptions {
  readonly concurrency: number;
  readonly signal: AbortSignal;
  readonly include?: ((entry: WalkEntry, member: string) => boolean) | undefined;
}

/** A fully resolved extraction entry ready to be written. */
export interface MaterializedEntry {
  readonly target: ResolvedTarget;
  readonly kind: ArchiveEntryKind;
  readonly mode: number;
  readonly data?: Buffer | undefined;
  readonly linkname?: string | undefined;
}

/**
 * Builds the shared archive path field.
 *
 * @param description - Field description.
 * @returns The path schema.
 */
export function archivePathField(description: string): TString {
  return Type.String({ minLength: 1, description });
}

/**
 * Builds the shared optional archive string field.
 *
 * @param description - Field description.
 * @returns The optional string schema.
 */
export function archiveTextField(description: string): TOptional<TString> {
  return Type.Optional(Type.String({ description }));
}

/**
 * Builds the shared non-empty archive list field.
 *
 * @param description - Field description.
 * @returns The optional string array schema.
 */
export function archiveListField(description: string): TOptional<TArray<TString>> {
  return Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description }));
}

/**
 * Builds the shared verbose listing field.
 *
 * @param description - Field description.
 * @returns The optional verbose schema.
 */
export function archiveVerboseField(description: string): TOptional<TBoolean> {
  return Type.Optional(Type.Boolean({ description }));
}

/**
 * Reads an archive file and maps an OS failure to a stable code.
 *
 * @param full - Archive path.
 * @returns Archive bytes.
 */
export async function readArchiveFile(full: string): Promise<Buffer> {
  return withFsErrors(async () : Promise<Buffer> => fs.readFile(full));
}

/**
 * Runs a filesystem operation and maps OS failures to stable codes.
 *
 * @param operation - Filesystem operation.
 * @returns Its result.
 */
async function withFsErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * Filters named archive entries by an optional member list.
 *
 * @param all - All parsed entries.
 * @param members - Requested names, or undefined for all.
 * @returns Selected entries in their original order.
 */
export function selectNamed<T extends { readonly name: string }>(
  all: readonly T[],
  members: readonly string[] | undefined,
): T[] {
  if (members === undefined) return [...all];
  const wanted: Set<string> = new Set<string>(members);
  return all.filter((entry: T) : boolean => wanted.has(entry.name));
}

/**
 * Normalizes an archive member name for ar/cpio extraction.
 *
 * @param name - Raw member name.
 * @returns A safe relative path.
 */
export function safeMemberName(name: string): string {
  const normalized: string = name.replaceAll("\\", "/").replace(/^\/+/, "");
  const parts: string[] = normalized.split("/").filter((part: string) : boolean => part !== "" && part !== ".");
  if (parts.length === 0 || parts.includes("..")) {
    throw new FsError(`Unsafe archive member: "${name}".`, "archive");
  }
  return parts.join("/");
}

/**
 * Normalizes a tar/zip member name, optionally stripping leading components.
 *
 * @param name - Raw member name.
 * @param strip - Leading components to drop.
 * @returns A safe relative path, or undefined when nothing remains.
 */
export function safeMemberPath(name: string, strip: number = 0): string | undefined {
  if (name.includes("\0") || path.isAbsolute(name)) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const parts: string[] = name.split("/").filter((part: string) : boolean => part.length > 0);
  if (parts.includes("..")) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const stripped: string[] = parts.slice(strip);
  return stripped.length === 0 ? undefined : stripped.join(path.sep);
}

/**
 * Formats an archive member name with forward slashes.
 *
 * @param name - Platform path.
 * @returns The archive member name.
 */
export function archiveName(name: string): string {
  return name.split(path.sep).join("/");
}

/**
 * Derives an extraction entry kind from Unix mode bits.
 *
 * @param mode - Unix mode.
 * @returns The entry kind.
 */
export function archiveKindFromMode(mode: number): ArchiveEntryKind {
  if ((mode & 0o170000) === 0o040000) return "directory";
  if ((mode & 0o170000) === 0o120000) return "symlink";
  return "file";
}

/**
 * Reads stream input for archive creation, requiring data from somewhere.
 *
 * @param input - Tool input carrying the optional inline text.
 * @param io - Tool IO.
 * @returns Input bytes.
 */
export async function requireToolInput(input: { readonly input?: unknown }, io: IO): Promise<Buffer> {
  if (input.input === undefined && io.stdin === undefined) {
    throw new FsError("create requires paths, input, or stdin.", "invalid");
  }
  return io.stdin === undefined
    ? Buffer.from(String(input.input), "utf8")
    : await collect(io.stdin);
}

/**
 * Resolves the directory archive extraction writes into.
 *
 * @param ctx - Run context.
 * @param directory - Requested directory, or undefined for the current one.
 * @returns The resolved extraction root.
 */
export async function extractionRoot(ctx: RunContext, directory: string = "."): Promise<ResolvedTarget> {
  return resolveOutputTarget(ctx.sandbox, directory);
}

/**
 * Resolves one archive member destination and validates a link target.
 *
 * @param ctx - Run context.
 * @param root - Extraction root path.
 * @param name - Safe relative member name.
 * @param kind - Member kind.
 * @param linkname - Symlink target when the member is a link.
 * @returns The resolved destination.
 */
export async function planArchiveTarget(
  ctx: RunContext,
  root: string,
  name: string,
  kind: ArchiveEntryKind,
  linkname?: string,
): Promise<ResolvedTarget> {
  throwIfAborted(ctx.signal);
  if (kind === "symlink" && linkname !== undefined) assertSafeLinkTarget(linkname);
  return resolveArchiveTarget(ctx.sandbox, root, path.join(root, name), kind);
}

/**
 * Validates a planned extraction and asserts one bulk permission request.
 *
 * @param ctx - Run context.
 * @param plans - Planned extraction entries.
 * @param root - Extraction root target.
 * @returns Nothing.
 */
export async function assertExtractionPlan(
  ctx: RunContext,
  plans: readonly { readonly target: ResolvedTarget; readonly kind: ArchiveEntryKind }[],
  root: ResolvedTarget,
): Promise<void> {
  throwIfAborted(ctx.signal);
  assertArchiveSymlinkPlan(plans);
  await assertArchivePlan(
    ctx.permission,
    plans,
    { target: root, boundary: root.full },
  );
}

/**
 * Creates a directory and maps OS failures to stable codes.
 *
 * @param full - Directory path.
 * @returns Nothing.
 */
export async function makeArchiveDirectory(full: string): Promise<void> {
  await withFsErrors(async () : Promise<void> => {
    await fs.mkdir(full, { recursive: true });
  });
}

/**
 * Writes archive bytes to the archive output path.
 *
 * @param ctx - Run context.
 * @param full - Archive path.
 * @param data - Encoded archive bytes.
 * @returns Nothing.
 */
export async function writeArchiveOutput(
  ctx: RunContext,
  full: string,
  data: Buffer,
): Promise<void> {
  await writeOutput(
    full,
    data,
    false,
    0o666,
    ctx.signal,
  );
}

/**
 * Builds the standard archive member listing result.
 *
 * @param archive - Archive path echoed to the caller.
 * @param names - Processed member names.
 * @param list - Whether to include the newline-separated listing text.
 * @returns The tool result.
 */
export function archiveResult(
  archive: string,
  names: readonly string[],
  list: boolean = false,
): ToolResult {
  const text: string = list ? names.map((name: string) : string => `${name}\n`).join("") : "";
  return textResult(text, { archive, members: names });
}

/**
 * Writes an archive file, creating its parent directory and applying its mode.
 *
 * @param ctx - Run context.
 * @param full - Destination path.
 * @param data - File bytes.
 * @param mode - Entry mode.
 * @returns Nothing.
 */
export async function writeArchiveFile(
  ctx: RunContext,
  full: string,
  data: Buffer,
  mode: number,
): Promise<void> {
  await makeArchiveDirectory(path.dirname(full));
  const safe: number = safeMode(mode);
  await writeOutput(
    full,
    data,
    false,
    safe,
    ctx.signal,
    safe,
  );
}

/**
 * Creates an archive symlink after creating its parent directory.
 *
 * @param full - Destination path.
 * @param linkname - Symlink target.
 * @returns Nothing.
 */
export async function writeArchiveSymlink(full: string, linkname: string): Promise<void> {
  await makeArchiveDirectory(path.dirname(full));
  await withFsErrors(async () : Promise<void> => {
    await fs.symlink(linkname, full);
  });
}

/**
 * Writes one resolved extraction entry.
 *
 * @param ctx - Run context.
 * @param entry - Entry target, kind, mode, and payload.
 * @returns Nothing.
 */
export async function materializeArchiveEntry(
  ctx: RunContext,
  entry: MaterializedEntry,
): Promise<void> {
  if (entry.kind === "directory") {
    await makeArchiveDirectory(entry.target.full);
    return;
  }
  if (entry.kind === "symlink") {
    await writeArchiveSymlink(entry.target.full, entry.linkname ?? "");
    return;
  }
  await writeArchiveFile(
    ctx,
    entry.target.full,
    entry.data ?? Buffer.alloc(0),
    entry.mode,
  );
}

/** One planned extraction run. */
export interface ExtractionRun<TSource, TPlan extends { readonly target: ResolvedTarget; readonly kind: ArchiveEntryKind }> {
  readonly sources: readonly TSource[];
  readonly root: ResolvedTarget;
  readonly plan: (source: TSource) => Promise<TPlan>;
  readonly write: (item: TPlan) => Promise<void>;
  readonly nameOf: (item: TPlan) => string;
  readonly modeOf: (item: TPlan) => number;
  readonly prepare?: (() => Promise<void>) | undefined;
}

/**
 * Plans, validates, writes, and applies modes for one extraction run.
 *
 * @param ctx - Run context.
 * @param run - Sources, root, and per-item callbacks.
 * @returns Written member names.
 */
export async function runArchiveExtraction<TSource, TPlan extends { readonly target: ResolvedTarget; readonly kind: ArchiveEntryKind }>(
  ctx: RunContext,
  run: ExtractionRun<TSource, TPlan>,
): Promise<string[]> {
  const planned: TPlan[] = await mapLimit(
    run.sources,
    ctx.concurrency,
    run.plan,
    ctx.signal,
  );
  await assertExtractionPlan(ctx, planned, run.root);
  if (run.prepare !== undefined) await run.prepare();
  const names: string[] = [];
  for (const item of planned) {
    throwIfAborted(ctx.signal);
    await run.write(item);
    names.push(run.nameOf(item));
  }
  await applyDirectoryModes(ctx, planned, run.modeOf);
  return names;
}

/**
 * Applies directory modes deepest-first after extraction.
 *
 * @param ctx - Run context.
 * @param plans - Planned extraction entries.
 * @param modeOf - Reads the entry mode.
 * @returns Nothing.
 */
export async function applyDirectoryModes<T extends { readonly target: ResolvedTarget; readonly kind: ArchiveEntryKind }>(
  ctx: RunContext,
  plans: readonly T[],
  modeOf: (plan: T) => number,
): Promise<void> {
  for (const plan of finalDirectoryPlans(plans)) {
    throwIfAborted(ctx.signal);
    await chmodDirectoryNoFollow(
      plan.target.full,
      safeDirectoryMode(modeOf(plan)),
    );
  }
}

/**
 * Asserts source permissions plus the archive output permission.
 *
 * @param ctx - Run context.
 * @param members - Collected source members.
 * @param archive - Archive output target.
 * @returns Nothing.
 */
export async function assertArchiveSourcePermissions(
  ctx: RunContext,
  members: readonly SourceMember[],
  archive: ResolvedTarget,
): Promise<void> {
  const entries: { target: ResolvedTarget; boundary: string; }[] = await mapLimit(
    members,
    ctx.concurrency,
    async (member: SourceMember) : Promise<{ target: ResolvedTarget; boundary: string; }> => ({
      target: await ctx.sandbox.resolveExisting(member.full, { allowRoot: true }),
      boundary: member.stats.isDirectory() ? member.full : path.dirname(member.full),
    }),
    ctx.signal,
  );
  await ctx.permission.assert([...entries, { target: archive, boundary: outputBoundary(archive.full) }]);
}

/**
 * Collects a tree's descendants as archive source members.
 *
 * @param full - Directory path.
 * @param name - Archive member name of the directory.
 * @param options - Traversal options and optional member filter.
 * @returns Descendant source members in walk order.
 */
export async function walkArchiveMembers(
  full: string,
  name: string,
  options: ArchiveWalkOptions,
): Promise<SourceMember[]> {
  const walked: WalkEntry[] = await walkAll(full, {
    recursive: true,
    includeHidden: true,
    concurrency: options.concurrency,
    signal: options.signal,
  });
  const members: SourceMember[] = [];
  for (const entry of walked) {
    const member: string = `${name}/${archiveName(path.relative(full, entry.path))}`;
    if (options.include?.(entry, member) === false) continue;
    members.push({
      name: member,
      full: entry.path,
      stats: entry.stats,
    });
  }
  return members;
}
