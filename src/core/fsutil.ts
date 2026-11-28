/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import * as fs from "node:fs/promises";
import * as path from "node:path";
import { constants } from "node:fs";
import type { Dirent, Stats } from "node:fs";
import type { BigIntStats } from "node:fs";
import { FsError, fromErrno, isMissing } from "./errors.js";
import { formatMode } from "./mode.js";
import { createLimiter, mapLimit } from "./parallel.js";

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

async function* walkAt(
  current: string,
  depth: number,
  maxDepth: number,
  options: WalkOptions,
): AsyncGenerator<WalkEntry> {
  if (options.signal?.aborted) throw new FsError("Operation interrupted.", "interrupted");
  let entries: Dirent<string>[];
  try {
    entries = await fs.readdir(current, { withFileTypes: true });
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
  const visible: Dirent<string>[] = options.includeHidden ? entries : entries.filter((dirent: Dirent<string>) : boolean => !dirent.name.startsWith("."));
  const resolved: (WalkEntry | undefined)[] = await mapLimit(
    visible,
    Math.max(1, options.concurrency ?? 1),
    async (dirent: Dirent<string>): Promise<WalkEntry | undefined> => {
      const full: string = path.join(current, dirent.name);
      try {
        const stats: Stats = options.followSymlinks ? await fs.stat(full) : await fs.lstat(full);
        return { path: full, name: dirent.name, stats };
      } catch (error: unknown) {
        /* v8 ignore next 3 */
        if (isMissing(error)) return undefined;
        /* v8 ignore next */
        throw fromErrno(error, "access");
      }
    },
    options.signal,
  );

  for (const entry of (((resolved as unknown as Iterable<WalkEntry | undefined>) as unknown as Iterable<WalkEntry | undefined>) as unknown as Iterable<WalkEntry | undefined>)) {
    /* v8 ignore next */
    if (entry === undefined) continue;
    yield entry;
    if (depth + 1 < maxDepth && entry.stats.isDirectory()) {
      yield* walkAt(
               entry.path,
               depth + 1,
               maxDepth,
               options,
             );
    }
  }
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

async function walkDir(
  current: string,
  depth: number,
  maxDepth: number,
  options: WalkOptions,
  gate: <T>(fn: () => Promise<T>) => Promise<T>,
): Promise<WalkEntry[]> {
  if (options.signal?.aborted) throw new FsError("Operation interrupted.", "interrupted");
  let entries: Dirent<string>[];
  try {
    entries = await gate(() : Promise<Dirent<string>[]> => fs.readdir(current, { withFileTypes: true }));
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
  const visible: Dirent<string>[] = options.includeHidden ? entries : entries.filter((dirent: Dirent<string>) : boolean => !dirent.name.startsWith("."));
  const resolved: (WalkEntry | undefined)[] = await Promise.all(
    visible.map(async (dirent: Dirent<string>): Promise<WalkEntry | undefined> => {
      const full: string = path.join(current, dirent.name);
      try {
        const stats: Stats = await gate(() : Promise<Stats> => (options.followSymlinks ? fs.stat(full) : fs.lstat(full)));
        return { path: full, name: dirent.name, stats };
      } catch (error: unknown) {
        /* v8 ignore next 3 */
        if (isMissing(error)) return undefined;
        /* v8 ignore next */
        throw fromErrno(error, "access");
      }
    }),
  );
  const subtrees: (WalkEntry[] | undefined)[] = await Promise.all(
    resolved.map((entry: WalkEntry | undefined) : Promise<undefined> | Promise<WalkEntry[]> =>
      entry === undefined || depth + 1 >= maxDepth || !entry.stats.isDirectory()
        ? Promise.resolve(undefined)
        : walkDir(
            entry.path,
            depth + 1,
            maxDepth,
            options,
            gate,
          ),
    ),
  );

  const output: WalkEntry[] = [];
  for (let index: number = 0; index < resolved.length; index++) {
    const entry: WalkEntry | undefined = resolved[index];
    /* v8 ignore next */
    if (entry === undefined) continue;
    output.push(entry);
    const subtree: WalkEntry[] | undefined = subtrees[index];
    /* v8 ignore next */
    if (subtree !== undefined) output.push(...subtree);
  }
  return output;
}

export type CopyLimiter = <T>(fn: () => Promise<T>) => Promise<T>;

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
 * Copies a directory tree and returns the entry count.
 *
 * @param {string} src
 * @param {string} dest
 * @param {CopyOptions} options
 * @returns {Promise<number>}
 */
export async function copyTree(src: string, dest: string, options: CopyOptions): Promise<number> {
  if (options.signal?.aborted) throw new FsError("Operation interrupted.", "interrupted");
  const limit: CopyLimiter = options.limiter ?? immediate;
  const stats: Stats = await limit(() : Promise<Stats> => (options.dereference === false ? fs.lstat(src) : fs.stat(src)));
  if (options.update === true) {
    try {
      const destStats: Stats = await limit(() : Promise<Stats> => fs.lstat(dest));
      /* v8 ignore next */
      if (destStats.mtimeMs >= stats.mtimeMs) {
        options.onSkip?.();
        return 0;
      }
    } catch (error: unknown) {
      /* v8 ignore next 2 */
      if (!isMissing(error)) throw fromErrno(error, "access");
    }
  }

  if (stats.isSymbolicLink() && options.dereference === false) {
    const target: string = await limit(() : Promise<string> => fs.readlink(src));
    await limit(() : Promise<void> => ensureParent(dest));
    try {
      await limit(() : Promise<void> => fs.symlink(target, dest));
    } catch (error: unknown) {
      /* v8 ignore next */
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

  if (stats.isDirectory()) {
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
      /* v8 ignore next */
      throw fromErrno(error);
    }
    const entries: string[] = await limit(() : Promise<string[]> => fs.readdir(src));
    const parallelism: number = Math.max(1, options.concurrency);
    let index: number = 0;
    const workers: Promise<number>[] = Array.from({ length: Math.min(parallelism, entries.length) }, async () : Promise<number> => {
      let copied: number = 0;
      for (;;) {
        const current: number = index++;
        if (current >= entries.length) break;
        const name: string = entries[current] as string;
        copied += await copyTree(
                          path.join(src, name),
                          path.join(dest, name),
                          options,
                        );
      }
      return copied;
    });
    const copied: number = 1 + (await Promise.all(workers)).reduce((sum: number, value: number) : number => sum + value, 0);
    if (options.preserve === true) await limit(() : Promise<void> => preserve(dest, stats));
    return copied;
  }

  if (!stats.isFile()) {
    throw new FsError(`"${src}" is not a regular file or directory.`, "unsupported");
  }
  const existing: Stats | BigIntStats | undefined = await lstatOptional(dest, limit);
  if (options.noClobber === true && existing !== undefined) {
    options.onSkip?.();
    return 0;
  }
  if (existing?.isSymbolicLink() === true) {
    throw new FsError(`Refusing to write through symbolic link: "${dest}".`, "invalid");
  }
  if (
    existing !== undefined &&
    num(existing.dev) === num(stats.dev) &&
    num(existing.ino) === num(stats.ino)
  ) {
    throw new FsError(`"${src}" and destination are the same file.`, "invalid");
  }
  await limit(() : Promise<void> => ensureParent(dest));
  try {
    await limit(() : Promise<void> => fs.copyFile(
                                        src,
                                        dest,
                                        options.noClobber === true ? constants.COPYFILE_EXCL : 0),
                                      );
  } catch (error: unknown) {
    /* v8 ignore next */
    if (options.noClobber === true && isExists(error)) {
      options.onSkip?.();
      return 0;
    }
    /* v8 ignore next */
    throw fromErrno(error);
  }
  if (options.preserve === true) await limit(() : Promise<void> => preserve(dest, stats));
  return 1;
}

async function lstatOptional(
  dest: string,
  limit: CopyLimiter,
): Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined> {
  try {
    return await limit(() : Promise<Stats> => fs.lstat(dest));
  } catch (error: unknown) {
    /* v8 ignore next */
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}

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
    /* v8 ignore next */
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

async function loadIds(file: string): Promise<IdTable | undefined> {
  const cached: IdTable | undefined = idTables.get(file);
  if (cached !== undefined) return cached;
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  } catch {
    /* v8 ignore next */
    return undefined;
  }
  const table: IdTable = { byId: new Map(), byName: new Map() };
  for (const line of (((text.split("\n") as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
    const fields: string[] = line.split(":");
    if (fields.length >= 3) {
      const id: number = Number(fields[2]);
      const name: string = fields[0] as string;
      table.byId.set(id, name);
      table.byName.set(name, id);
    }
  }
  idTables.set(file, table);
  return table;
}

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

/**
 * Returns the ls-style type name for file stats.
 *
 * @param {Awaited<ReturnType<typeof fs.lstat>>} stats
 * @returns {string}
 */
export function typeName(stats: Awaited<ReturnType<typeof fs.lstat>>): string {
  if (stats.isDirectory()) return "directory";
  if (stats.isSymbolicLink()) return "symbolic link";
  if (stats.isFile()) return "regular file";
  if (stats.isFIFO()) return "fifo";
  /* v8 ignore next */
  if (stats.isSocket()) return "socket";
  /* v8 ignore next */
  if (stats.isCharacterDevice()) return "character special file";
  /* v8 ignore next */
  if (stats.isBlockDevice()) return "block special file";
  /* v8 ignore next */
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
