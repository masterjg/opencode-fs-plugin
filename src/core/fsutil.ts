import { fs } from "./runtime.js";
import * as path from "node:path";
import { constants } from "node:fs";
import type { Stats } from "node:fs";
import type { BigIntStats } from "node:fs";
import { FsError, fromErrno, isMissing, type FsErrorCode } from "./errors.js";
import { formatMode } from "./mode.js";
import { createLimiter } from "./parallel.js";
import { assertNotAborted, walkDir } from "./traversal/walk.js";
import type { RunContext } from "./types.js";

/** Stats for a path in the runtime filesystem. */
type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

/** Target resolved by a followed sandbox lookup. */
type FollowedTarget = Awaited<ReturnType<RunContext["sandbox"]["resolveFollow"]>>;

export interface WalkEntry {
  readonly path: string;
  readonly name: string;
  readonly stats: Awaited<ReturnType<typeof fs.lstat>>;
}

export interface WalkOptions {
  readonly recursive?: boolean;
  readonly followSymlinks?: boolean;
  readonly maxDepth?: number;
  readonly includeHidden?: boolean;
  readonly signal?: AbortSignal;
  /** Parallel entry stats per directory. Default: 1 (sequential). */
  readonly concurrency?: number;
}

/**
 * Runs one filesystem syscall and maps a failure to a stable error code.
 *
 * @param run - Syscall to run.
 * @param fallback - Code for an unmapped errno.
 * @returns The syscall result.
 */
export async function syscall<T>(run: () => Promise<T>, fallback: FsErrorCode = "io"): Promise<T> {
  try {
    return await run();
  } catch (error: unknown) {
    throw fromErrno(error, fallback);
  }
}

/**
 * Stats a path without following a final symlink, or returns `undefined` when
 * it is missing.
 *
 * @param target - Path to inspect.
 * @returns Stats or `undefined`.
 */
export async function optionalLstat(target: string): Promise<FileStats | undefined> {
  try {
    return await fs.lstat(target);
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}

/**
 * Collect a tree with directory stats and subtree recursion running
 * concurrently. Syscalls share one limit, and results keep depth-first order.
 *
 * @param root -
 * @param options -
 * @returns
 */
export async function walkAll(root: string, options: WalkOptions = {}): Promise<WalkEntry[]> {
  const maxDepth: number = options.maxDepth ?? (options.recursive === false ? 0 : Infinity);
  const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(Math.max(1, options.concurrency ?? 1));
  return walkDir(
    root,
    0,
    maxDepth,
    options,
    gate,
  );
}

type CopyLimiter = <T>(fn: () => Promise<T>) => Promise<T>;

/** Traversal switches shared by every copy operation. */
interface CopySwitches {
  readonly recursive?: boolean;
  readonly dereference?: boolean;
  readonly preserve?: boolean;
}

/** Destination switches shared by every copy operation. */
interface CopyReplace {
  readonly noClobber?: boolean;
  readonly update?: boolean;
}

export interface CopyOptions extends CopySwitches, CopyReplace {
  readonly signal?: AbortSignal;
  readonly concurrency: number;
  /** Shared syscall limiter for nested trees; never held across recursion. */
  readonly limiter?: CopyLimiter;
  /** Called when noClobber or update leaves an existing destination in place. */
  readonly onSkip?: () => void;
}

/**
 * Stats the copy source, following symlinks unless dereferencing is disabled.
 *
 * @param src -
 * @param options -
 * @param limit -
 * @returns
 */
async function sourceStats(src: string, options: CopyOptions, limit: CopyLimiter): Promise<Stats> {
  return limit(() : Promise<Stats> => (options.dereference === false ? fs.lstat(src) : fs.stat(src)));
}

/**
 * Reports whether an `update` copy must leave an existing destination alone.
 *
 * @param dest -
 * @param stats -
 * @param options -
 * @param limit -
 * @returns
 */
async function shouldSkipExisting(dest: string, stats: Stats, options: CopyOptions, limit: CopyLimiter): Promise<boolean> {
  if (options.update !== true) return false;
  const destStats: FileStats | undefined = await lstatOptional(dest, limit);
  if (destStats !== undefined && destStats.mtimeMs >= stats.mtimeMs) {
    options.onSkip?.();
    return true;
  }
  return false;
}

/** One symbolic-link copy request. */
type LinkJob = Readonly<{ src: string; dest: string; options: CopyOptions; limit: CopyLimiter }>;

/**
 * Copies one symbolic link, replacing a destination unless noClobber is set.
 *
 * @param job -
 * @returns
 */
async function copyLink(job: LinkJob): Promise<number> {
  const target: string = await job.limit(() : Promise<string> => fs.readlink(job.src));
  await job.limit(() : Promise<void> => ensureParent(job.dest));
  try {
    await job.limit(() : Promise<void> => fs.symlink(target, job.dest));
  } catch (error: unknown) {
    if (!isExists(error)) throw fromErrno(error);
    if (job.options.noClobber === true) {
      job.options.onSkip?.();
      return 0;
    }
    await job.limit(() : Promise<void> => fs.unlink(job.dest));
    await job.limit(() : Promise<void> => fs.symlink(target, job.dest));
  }
  return 1;
}

/**
 * Copies the entries of one directory with bounded parallel workers.
 *
 * @param src -
 * @param dest -
 * @param entries -
 * @param options -
 * @returns
 */
async function copyEntries(src: string, dest: string, entries: readonly string[], options: CopyOptions): Promise<number> {
  const parallelism: number = Math.max(1, options.concurrency);
  let index: number = 0;
  const workers: Promise<number>[] = Array.from({ length: Math.min(parallelism, entries.length) }, async () : Promise<number> => {
    let copied: number = 0;
    for (;;) {
      const current: number = index++;
      if (current >= entries.length) break;
      const name: string = String(entries[current]);
      copied += await copyTree(
        path.join(src, name),
        path.join(dest, name),
        options,
      );
    }
    return copied;
  });
  return (await Promise.all(workers)).reduce((sum: number, value: number) : number => sum + value, 0);
}

/**
 * Copies one directory subtree.
 *
 * @param src -
 * @param dest -
 * @param stats -
 * @param options -
 * @param limit -
 * @returns
 */
async function copyDirectory(src: string, dest: string, stats: Stats, options: CopyOptions, limit: CopyLimiter): Promise<number> {
  if (options.recursive !== true) {
    throw new FsError(`"${src}" is a directory; recursive is required.`, "not-file");
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, limit);
  assertNotSymlink(dest, existing);
  await limit(() : Promise<string | undefined> => syscall(() : Promise<string | undefined> => fs.mkdir(dest, { recursive: true })));
  const entries: string[] = await limit(() : Promise<string[]> => syscall(() : Promise<string[]> => fs.readdir(src)));
  const copied: number = await copyEntries(
    src,
    dest,
    entries,
    options,
  );
  if (options.preserve === true) await limit(() : Promise<void> => preserve(dest, stats));
  return 1 + copied;
}

/**
 * Rejects a destination that is already a symbolic link.
 *
 * @param dest -
 * @param existing -
 */
function assertNotSymlink(dest: string, existing: Stats | BigIntStats | undefined): void {
  if (existing?.isSymbolicLink() === true) {
    throw new FsError(`Refusing to write through symbolic link: "${dest}".`, "invalid");
  }
}

/**
 * Rejects a copy whose destination is the source file itself.
 *
 * @param src -
 * @param stats -
 * @param existing -
 */
function assertDistinctFiles(src: string, stats: Stats, existing: Stats | BigIntStats | undefined): void {
  if (existing === undefined) return;
  if (num(existing.dev) === num(stats.dev) && num(existing.ino) === num(stats.ino)) {
    throw new FsError(`"${src}" and destination are the same file.`, "invalid");
  }
}

/** Shared options and limiter for a single copy step. */
type CopyRun = Readonly<{ options: CopyOptions; limit: CopyLimiter }>;

/** One regular-file copy request. */
type FileJob = CopyRun & Readonly<{ dest: string; stats: Stats }>;

/**
 * Copies file content, reporting a noClobber race as a skip, then applies
 * preserved metadata.
 *
 * @param src -
 * @param job -
 * @returns
 */
async function copyFileContent(src: string, job: FileJob): Promise<number> {
  try {
    await job.limit(() : Promise<void> => fs.copyFile(
      src,
      job.dest,
      job.options.noClobber === true ? constants.COPYFILE_EXCL : 0,
    ),
    );
  } catch (error: unknown) {
    if (job.options.noClobber === true && isExists(error)) {
      job.options.onSkip?.();
      return 0;
    }
    throw fromErrno(error);
  }
  if (job.options.preserve === true) await job.limit(() : Promise<void> => preserve(job.dest, job.stats));
  return 1;
}

/**
 * Reports whether a noClobber copy must leave an existing destination alone.
 *
 * @param options -
 * @param existing -
 * @returns
 */
function skipNoClobber(options: CopyOptions, existing: Stats | BigIntStats | undefined): boolean {
  if (options.noClobber !== true || existing === undefined) return false;
  options.onSkip?.();
  return true;
}

/**
 * Copies one regular file.
 *
 * @param src -
 * @param dest -
 * @param run -
 * @returns
 */
async function copyFile(src: string, dest: string, run: CopyRun & Readonly<{ stats: Stats }>): Promise<number> {
  if (!run.stats.isFile()) {
    throw new FsError(`"${src}" is not a regular file or directory.`, "unsupported");
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, run.limit);
  if (skipNoClobber(run.options, existing)) return 0;
  assertNotSymlink(dest, existing);
  assertDistinctFiles(src, run.stats, existing);
  await run.limit(() : Promise<void> => ensureParent(dest));
  return copyFileContent(src, {
    dest,
    stats: run.stats,
    options: run.options,
    limit: run.limit,
  });
}

/**
 * Reports whether the source is a link copied as a link.
 *
 * @param stats -
 * @param options -
 * @returns
 */
function isLinkCopy(stats: Stats, options: CopyOptions): boolean {
  return stats.isSymbolicLink() && options.dereference === false;
}

/**
 * Copies a directory tree and returns the entry count.
 *
 * @param src -
 * @param dest -
 * @param options -
 * @returns
 */
export async function copyTree(src: string, dest: string, options: CopyOptions): Promise<number> {
  assertNotAborted(options.signal);
  const limit: CopyLimiter = options.limiter ?? immediate;
  const stats: Stats = await sourceStats(
    src,
    options,
    limit,
  );
  if (await shouldSkipExisting(
    dest,
    stats,
    options,
    limit,
  )) return 0;
  if (isLinkCopy(stats, options)) {
    return copyLink({
      src,
      dest,
      options,
      limit,
    });
  }
  if (stats.isDirectory()) {
    return copyDirectory(
      src,
      dest,
      stats,
      options,
      limit,
    );
  }
  return copyFile(src, dest, { stats, options, limit });
}

/**
 * @param dest -
 * @param limit -
 * @returns
 */
async function lstatOptional(dest: string, limit: CopyLimiter): Promise<FileStats | undefined> {
  return limit(() : Promise<FileStats | undefined> => optionalLstat(dest));
}

/**
 * @param fn -
 * @returns
 */
function immediate<T>(fn: () => Promise<T>): Promise<T> {
  return fn();
}

/**
 * Creates the parent directory of a destination path.
 *
 * @param dest -
 * @returns
 */
export async function ensureParent(dest: string): Promise<void> {
  await syscall(() : Promise<string | undefined> => fs.mkdir(path.dirname(dest), { recursive: true }));
}

/**
 * Converts a number or bigint to a number.
 *
 * @param value -
 * @returns
 */
export function num(value: number | bigint): number {
  return typeof value === "bigint" ? Number(value) : value;
}

/**
 * Applies source ownership and mode metadata to a path.
 *
 * @param dest -
 * @param stats -
 * @returns
 */
export async function preserve(dest: string, stats: Awaited<ReturnType<typeof fs.stat>>): Promise<void> {
  const current: FileStats = await syscall(() : Promise<FileStats> => fs.lstat(dest), "io");
  if (current.isSymbolicLink()) {
    throw new FsError(`Refusing to preserve metadata through symbolic link: "${dest}".`, "invalid");
  }
  await syscall(async () : Promise<void> => {
    await fs.chmod(dest, num(stats.mode) & 0o7777);
    await fs.utimes(
      dest,
      stats.atime,
      stats.mtime,
    );
  }, "io");
}

/**
 * Looks up a user name for a uid.
 *
 * @param uid -
 * @returns
 */
export async function lookupUser(uid: number): Promise<string> {
  return lookupName("/etc/passwd", uid);
}

/**
 * Returns the name for an id, falling back to its numeric text.
 *
 * @param file -
 * @param id -
 * @returns
 */
async function lookupName(file: string, id: number): Promise<string> {
  return (await lookupId(file, id)) ?? String(id);
}

/**
 * Looks up a group name for a gid.
 *
 * @param gid -
 * @returns
 */
export async function lookupGroup(gid: number): Promise<string> {
  const name: string = await lookupName("/etc/group", gid);
  return name;
}

interface IdTable {
  readonly byId: Map<number, string>;
  readonly byName: Map<string, number>;
}

const idTables: Map<string, IdTable> = new Map<string, IdTable>();

/**
 * @param file -
 * @returns
 */
async function loadIds(file: string): Promise<IdTable | undefined> {
  const cached: IdTable | undefined = idTables.get(file);
  if (cached !== undefined) return cached;
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  } catch {
    return undefined;
  }
  const table: IdTable = { byId: new Map(), byName: new Map() };
  const lines: string[] = text.split("\n");
  for (const line of lines) {
    const fields: string[] = line.split(":");
    if (fields.length >= 3) {
      const id: number = Number(fields[2]);
      const name: string = String(fields[0]);
      table.byId.set(id, name);
      table.byName.set(name, id);
    }
  }
  idTables.set(file, table);
  return table;
}

/**
 * @param file -
 * @param id -
 * @returns
 */
async function lookupId(file: string, id: number): Promise<string | undefined> {
  return (await loadIds(file))?.byId.get(id);
}

/**
 * Resolves a user name or numeric uid.
 *
 * @param value -
 * @returns
 */
export async function resolveUid(value: string): Promise<number> {
  return resolveId(value, "/etc/passwd", "user");
}

/**
 * Resolves a numeric id or a name from a passwd/group file.
 *
 * @param value - Numeric id or name.
 * @param file - Source file.
 * @param label - Kind label for errors.
 * @returns The numeric id.
 */
async function resolveId(value: string, file: string, label: string): Promise<number> {
  if (/^\d+$/.test(value)) return Number(value);
  const id: number | undefined = (await loadIds(file))?.byName.get(value);
  if (id === undefined) throw new FsError(`Unknown ${label}: "${value}".`, "invalid");
  return id;
}

/**
 * Resolves a group name or numeric gid.
 *
 * @param value -
 * @returns
 */
export async function resolveGid(value: string): Promise<number> {
  const gid: number = await resolveId(value, "/etc/group", "group");
  return gid;
}

/**
 * Formats a timestamp in ls-style date form.
 *
 * @param date -
 * @param now -
 * @returns
 */
export function formatDate(date: Date, now: Date = new Date()): string {
  const month: string = date.toLocaleString("en-US", { month: "short" });
  const day: string = String(date.getDate()).padStart(2, " ");
  const sixMonths: number = 183 * 24 * 60 * 60 * 1000;
  const recent: boolean = Math.abs(now.getTime() - date.getTime()) < sixMonths;
  const time: string = recent
    ? `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
    : String(date.getFullYear());
  return `${month} ${day} ${recent ? time : ` ${time}`}`;
}

/** Stats predicates that name a file type, in reporting order. */
type StatKind =
  | "isDirectory"
  | "isSymbolicLink"
  | "isFile"
  | "isFIFO"
  | "isSocket"
  | "isCharacterDevice"
  | "isBlockDevice";

const TYPE_NAMES: readonly (readonly [StatKind, string])[] = [
  ["isDirectory", "directory"],
  ["isSymbolicLink", "symbolic link"],
  ["isFile", "regular file"],
  ["isFIFO", "fifo"],
  ["isSocket", "socket"],
  ["isCharacterDevice", "character special file"],
  ["isBlockDevice", "block special file"],
];

/**
 * Returns the ls-style type name for file stats.
 *
 * @param stats -
 * @returns
 */
export function typeName(stats: Awaited<ReturnType<typeof fs.lstat>>): string {
  for (const [kind, name] of TYPE_NAMES) {
    if (stats[kind]()) return name;
  }
  return "unknown";
}

/**
 * Returns the ls-style permission string.
 *
 * @param stats -
 * @returns
 */
export function modeString(stats: Awaited<ReturnType<typeof fs.lstat>>): string {
  return formatMode(num(stats.mode));
}

/**
 * Reports whether a path stays within a parent.
 *
 * @param parent -
 * @param child -
 * @returns
 */
export function isSubpath(parent: string, child: string): boolean {
  const rel: string = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Reports whether an error is EEXIST.
 *
 * @param error -
 * @returns
 */
export function isExists(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "EEXIST";
}

/**
 * Reports whether a path exists without following a final symlink.
 *
 * @param target - Path to test.
 * @returns Whether the path exists.
 */
export async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

/**
 * Issues one more syscall.
 *
 * @param run - Callback.
 * @returns Its result.
 */
async function runOptional<T>(run: () => Promise<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch (error: unknown) {
    if (!(error instanceof FsError) || error.code !== "not-found") throw error;
    return undefined;
  }
}

/**
 * Resolves an existing path and asserts the file boundary for it.
 *
 * @param ctx - Run context.
 * @param requested - Requested reference path.
 * @returns The resolved target.
 */
async function resolveReadableTarget(ctx: RunContext, requested: string): Promise<FollowedTarget> {
  const target: FollowedTarget = await ctx.sandbox.resolveFollow(requested);
  await ctx.permission.assert([{ target, boundary: ctx.sandbox.boundaryFor(target.full, "file") }]);
  return target;
}

/**
 * Reads the stats of an explicitly requested reference path.
 *
 * @param ctx - Run context.
 * @param reference - Reference path.
 * @returns Reference stats.
 */
export async function referenceStats(ctx: RunContext, reference: string): Promise<FileStats> {
  const target: FollowedTarget = await resolveReadableTarget(ctx, reference);
  return ctx.sandbox.lstat(target.full, reference);
}

/**
 * Reports the followed inode of a symlink, or undefined when it is missing.
 *
 * @param ctx - Run context.
 * @param requested - Requested symlink path.
 * @returns Device and inode numbers.
 */
export async function symlinkReferent(ctx: RunContext, requested: string): Promise<{ dev: number; ino: number } | undefined> {
  const stats: Awaited<ReturnType<typeof fs.stat>> | undefined = await runOptional(async () : Promise<Awaited<ReturnType<typeof fs.stat>>> => {
    const followed: FollowedTarget = await ctx.sandbox.resolveFollow(requested);
    return ctx.sandbox.stat(followed.full, requested);
  });
  return stats === undefined ? undefined : { dev: Number(stats.dev), ino: Number(stats.ino) };
}

/**
 * Returns existing stats or undefined when the target is missing.
 *
 * @param ctx - Run context.
 * @param full - Canonical path.
 * @param requested - Original requested path.
 * @returns Stats or undefined.
 */
export function sandboxLstatOptional(ctx: RunContext, full: string, requested: string): Promise<FileStats | undefined> {
  return runOptional(async () : Promise<FileStats> => ctx.sandbox.lstat(full, requested));
}

/**
 * Creates a file when missing and returns its stats.
 *
 * @param ctx - Run context.
 * @param full - Canonical path.
 * @param requested - Original requested path.
 * @returns Target stats.
 */
export async function createFileTarget(ctx: RunContext, full: string, requested: string): Promise<FileStats> {
  try {
    const handle: Awaited<ReturnType<typeof fs.open>> = await fs.open(full, "a");
    await handle.close();
    return await ctx.sandbox.lstat(full, requested);
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}
