import * as fs from "node:fs/promises";
import * as path from "node:path";
import { constants } from "node:fs";
import type { Stats } from "node:fs";
import type { BigIntStats } from "node:fs";
import { FsError, fromErrno, isMissing } from "./errors.js";
import { formatMode } from "./mode.js";
import { createLimiter } from "./parallel.js";
import { assertNotAborted, walkAt, walkDir } from "./traversal/walk.js";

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
 * Walks a directory tree as an async entry stream.
 *
 * @param {string} root
 * @param {WalkOptions} [options]
 * @returns {AsyncGenerator<WalkEntry>}
 */
export async function* walk(root: string, options: WalkOptions = {}): AsyncGenerator<WalkEntry> {
  const maxDepth: number = options.maxDepth ?? (options.recursive === false ? 0 : Infinity);
  yield* walkAt(
    root,
    0,
    maxDepth,
    options,
  );
}

/**
 * Collect a tree with directory stats and subtree recursion running
 * concurrently. Syscalls share one limit, and results keep depth-first order.
 * @primary
 *
 * @param {string} root
 * @param {WalkOptions} [options]
 * @returns {Promise<WalkEntry[]>}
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

export interface CopyOptions {
  readonly recursive?: boolean;
  readonly dereference?: boolean;
  readonly preserve?: boolean;
  readonly noClobber?: boolean;
  readonly update?: boolean;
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
 * @param {string} src
 * @param {CopyOptions} options
 * @param {CopyLimiter} limit
 * @returns {Promise<Stats>}
 */
async function sourceStats(src: string, options: CopyOptions, limit: CopyLimiter): Promise<Stats> {
  return limit(() : Promise<Stats> => (options.dereference === false ? fs.lstat(src) : fs.stat(src)));
}

/**
 * Reports whether an `update` copy must leave an existing destination alone.
 *
 * @param {string} dest
 * @param {Stats} stats
 * @param {CopyOptions} options
 * @param {CopyLimiter} limit
 * @returns {Promise<boolean>}
 */
async function shouldSkipExisting(
  dest: string,
  stats: Stats,
  options: CopyOptions,
  limit: CopyLimiter,
): Promise<boolean> {
  if (options.update !== true) return false;
  try {
    const destStats: Stats = await limit(() : Promise<Stats> => fs.lstat(dest));
    if (destStats.mtimeMs >= stats.mtimeMs) {
      options.onSkip?.();
      return true;
    }
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
  }
  return false;
}

/**
 * Copies one symbolic link, replacing a destination unless noClobber is set.
 *
 * @param {string} src
 * @param {string} dest
 * @param {CopyOptions} options
 * @param {CopyLimiter} limit
 * @returns {Promise<number>}
 */
async function copyLink(
  src: string,
  dest: string,
  options: CopyOptions,
  limit: CopyLimiter,
): Promise<number> {
  const target: string = await limit(() : Promise<string> => fs.readlink(src));
  await limit(() : Promise<void> => ensureParent(dest));
  try {
    await limit(() : Promise<void> => fs.symlink(target, dest));
  } catch (error: unknown) {
    if (!isExists(error)) throw fromErrno(error);
    if (options.noClobber === true) {
      options.onSkip?.();
      return 0;
    }
    await limit(() : Promise<void> => fs.unlink(dest));
    await limit(() : Promise<void> => fs.symlink(target, dest));
  }
  return 1;
}

/**
 * Copies the entries of one directory with bounded parallel workers.
 *
 * @param {string} src
 * @param {string} dest
 * @param {readonly string[]} entries
 * @param {CopyOptions} options
 * @returns {Promise<number>}
 */
async function copyEntries(
  src: string,
  dest: string,
  entries: readonly string[],
  options: CopyOptions,
): Promise<number> {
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
 * @param {string} src
 * @param {string} dest
 * @param {Stats} stats
 * @param {CopyOptions} options
 * @param {CopyLimiter} limit
 * @returns {Promise<number>}
 */
async function copyDirectory(
  src: string,
  dest: string,
  stats: Stats,
  options: CopyOptions,
  limit: CopyLimiter,
): Promise<number> {
  if (options.recursive !== true) {
    throw new FsError(`"${src}" is a directory; recursive is required.`, "not-file");
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, limit);
  if (existing?.isSymbolicLink() === true) {
    throw new FsError(`Refusing to write through symbolic link: "${dest}".`, "invalid");
  }
  try {
    await limit(() : Promise<string | undefined> => fs.mkdir(dest, { recursive: true }));
  } catch (error: unknown) {
    throw fromErrno(error);
  }
  const entries: string[] = await limit(() : Promise<string[]> => fs.readdir(src));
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
 * Rejects a copy whose destination is the source file itself.
 *
 * @param {string} src
 * @param {Stats} stats
 * @param {Stats | BigIntStats | undefined} existing
 */
function assertDistinctFiles(
  src: string,
  stats: Stats,
  existing: Stats | BigIntStats | undefined,
): void {
  if (existing === undefined) return;
  if (num(existing.dev) === num(stats.dev) && num(existing.ino) === num(stats.ino)) {
    throw new FsError(`"${src}" and destination are the same file.`, "invalid");
  }
}

/**
 * Copies file content, reporting a noClobber race as a skip, then applies
 * preserved metadata.
 *
 * @param {string} src
 * @param {string} dest
 * @param {Stats} stats
 * @param {CopyOptions} options
 * @param {CopyLimiter} limit
 * @returns {Promise<number>}
 */
async function copyFileContent(
  src: string,
  dest: string,
  stats: Stats,
  options: CopyOptions,
  limit: CopyLimiter,
): Promise<number> {
  try {
    await limit(() : Promise<void> => fs.copyFile(
      src,
      dest,
      options.noClobber === true ? constants.COPYFILE_EXCL : 0,
    ),
    );
  } catch (error: unknown) {
    if (options.noClobber === true && isExists(error)) {
      options.onSkip?.();
      return 0;
    }
    throw fromErrno(error);
  }
  if (options.preserve === true) await limit(() : Promise<void> => preserve(dest, stats));
  return 1;
}

/**
 * Reports whether a noClobber copy must leave an existing destination alone.
 *
 * @param {CopyOptions} options
 * @param {Stats | BigIntStats | undefined} existing
 * @returns {boolean}
 */
function skipNoClobber(options: CopyOptions, existing: Stats | BigIntStats | undefined): boolean {
  if (options.noClobber !== true || existing === undefined) return false;
  options.onSkip?.();
  return true;
}

/**
 * Copies one regular file.
 *
 * @param {string} src
 * @param {string} dest
 * @param {Stats} stats
 * @param {CopyOptions} options
 * @param {CopyLimiter} limit
 * @returns {Promise<number>}
 */
async function copyFile(
  src: string,
  dest: string,
  stats: Stats,
  options: CopyOptions,
  limit: CopyLimiter,
): Promise<number> {
  if (!stats.isFile()) {
    throw new FsError(`"${src}" is not a regular file or directory.`, "unsupported");
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, limit);
  if (skipNoClobber(options, existing)) return 0;
  if (existing?.isSymbolicLink() === true) {
    throw new FsError(`Refusing to write through symbolic link: "${dest}".`, "invalid");
  }
  assertDistinctFiles(
    src,
    stats,
    existing,
  );
  await limit(() : Promise<void> => ensureParent(dest));
  return copyFileContent(
    src,
    dest,
    stats,
    options,
    limit,
  );
}

/**
 * Reports whether the source is a link copied as a link.
 *
 * @param {Stats} stats
 * @param {CopyOptions} options
 * @returns {boolean}
 */
function isLinkCopy(stats: Stats, options: CopyOptions): boolean {
  return stats.isSymbolicLink() && options.dereference === false;
}

/**
 * Copies a directory tree and returns the entry count.
 *
 * @param {string} src
 * @param {string} dest
 * @param {CopyOptions} options
 * @returns {Promise<number>}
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
    return copyLink(
      src,
      dest,
      options,
      limit,
    );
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
  return copyFile(
    src,
    dest,
    stats,
    options,
    limit,
  );
}

/**
 * @param {string} dest
 * @param {CopyLimiter} limit
 * @returns {Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined>}
 */
async function lstatOptional(
  dest: string,
  limit: CopyLimiter,
): Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined> {
  try {
    return await limit(() : Promise<Stats> => fs.lstat(dest));
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}

/**
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
function immediate<T>(fn: () => Promise<T>): Promise<T> {
  return fn();
}

/**
 * Creates the parent directory of a destination path.
 *
 * @param {string} dest
 * @returns {Promise<void>}
 */
export async function ensureParent(dest: string): Promise<void> {
  try {
    await fs.mkdir(path.dirname(dest), { recursive: true });
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * Converts a number or bigint to a number.
 *
 * @param {number | bigint} value
 * @returns {number}
 */
export function num(value: number | bigint): number {
  return typeof value === "bigint" ? Number(value) : value;
}

/**
 * Applies source ownership and mode metadata to a path.
 *
 * @param {string} dest
 * @param {Awaited<ReturnType<typeof fs.stat>>} stats
 * @returns {Promise<void>}
 */
export async function preserve(dest: string, stats: Awaited<ReturnType<typeof fs.stat>>): Promise<void> {
  let current: Awaited<ReturnType<typeof fs.lstat>>;
  try {
    current = await fs.lstat(dest);
  } catch (error: unknown) {
    throw fromErrno(error, "io");
  }
  if (current.isSymbolicLink()) {
    throw new FsError(`Refusing to preserve metadata through symbolic link: "${dest}".`, "invalid");
  }
  try {
    await fs.chmod(dest, num(stats.mode) & 0o7777);
    await fs.utimes(
      dest,
      stats.atime,
      stats.mtime,
    );
  } catch (error: unknown) {
    throw fromErrno(error, "io");
  }
}

/**
 * Looks up a user name for a uid.
 *
 * @param {number} uid
 * @returns {Promise<string>}
 */
export async function lookupUser(uid: number): Promise<string> {
  return (await lookupId("/etc/passwd", uid)) ?? String(uid);
}

/**
 * Looks up a group name for a gid.
 *
 * @param {number} gid
 * @returns {Promise<string>}
 */
export async function lookupGroup(gid: number): Promise<string> {
  return (await lookupId("/etc/group", gid)) ?? String(gid);
}

interface IdTable {
  readonly byId: Map<number, string>;
  readonly byName: Map<string, number>;
}

const idTables: Map<string, IdTable> = new Map<string, IdTable>();

/**
 * @param {string} file
 * @returns {Promise<IdTable | undefined>}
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
 * @param {string} file
 * @param {number} id
 * @returns {Promise<string | undefined>}
 */
async function lookupId(file: string, id: number): Promise<string | undefined> {
  return (await loadIds(file))?.byId.get(id);
}

/**
 * Resolves a user name or numeric uid.
 *
 * @param {string} value
 * @returns {Promise<number>}
 */
export async function resolveUid(value: string): Promise<number> {
  if (/^\d+$/.test(value)) return Number(value);
  const id: number | undefined = (await loadIds("/etc/passwd"))?.byName.get(value);
  if (id === undefined) throw new FsError(`Unknown user: "${value}".`, "invalid");
  return id;
}

/**
 * Resolves a group name or numeric gid.
 *
 * @param {string} value
 * @returns {Promise<number>}
 */
export async function resolveGid(value: string): Promise<number> {
  if (/^\d+$/.test(value)) return Number(value);
  const id: number | undefined = (await loadIds("/etc/group"))?.byName.get(value);
  if (id === undefined) throw new FsError(`Unknown group: "${value}".`, "invalid");
  return id;
}

/**
 * Formats a timestamp in ls-style date form.
 *
 * @param {Date} date
 * @param {Date} [now]
 * @returns {string}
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
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats
 * @returns {string}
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
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats
 * @returns {string}
 */
export function modeString(stats: Awaited<ReturnType<typeof fs.lstat>>): string {
  return formatMode(num(stats.mode));
}

/**
 * Reports whether a path stays within a parent.
 *
 * @param {string} parent
 * @param {string} child
 * @returns {boolean}
 */
export function isSubpath(parent: string, child: string): boolean {
  const rel: string = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Reports whether an error is EEXIST.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isExists(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "EEXIST";
}
