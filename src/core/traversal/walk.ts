/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Dirent, Stats } from "node:fs";
import { FsError, fromErrno, isMissing } from "../errors.js";
import type { WalkEntry, WalkOptions } from "../fsutil.js";
import { mapLimit } from "../parallel.js";

/** Reads a directory's entries for a walk. */
type DirReader = () => Promise<Dirent<string>[]>;

/** Stats one walk entry, following a symlink when asked. */
type StatReader = (full: string, follow: boolean) => Promise<Stats>;

/**
 * Throws the interrupted domain error when the signal has aborted.
 *
 * @param {AbortSignal | undefined} signal
 */
export function assertNotAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new FsError("Operation interrupted.", "interrupted");
}

/**
 * Reads a directory and drops hidden entries unless they are included.
 *
 * @param {DirReader} read
 * @param {WalkOptions} options
 * @returns {Promise<Dirent<string>[]>}
 */
async function readVisibleEntries(read: DirReader, options: WalkOptions): Promise<Dirent<string>[]> {
  let entries: Dirent<string>[];
  try {
    entries = await read();
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
  return options.includeHidden ? entries : entries.filter((dirent: Dirent<string>) : boolean => !dirent.name.startsWith("."));
}

/**
 * Stats one directory entry, dropping it when it disappeared.
 *
 * @param {string} current
 * @param {Dirent<string>} dirent
 * @param {WalkOptions} options
 * @param {StatReader} stat
 * @returns {Promise<WalkEntry | undefined>}
 */
async function statEntry(
  current: string,
  dirent: Dirent<string>,
  options: WalkOptions,
  stat: StatReader,
): Promise<WalkEntry | undefined> {
  const full: string = path.join(current, dirent.name);
  try {
    const stats: Stats = await stat(full, options.followSymlinks === true);
    return {
      path: full,
      name: dirent.name,
      stats,
    };
  } catch (error: unknown) {
    /* v8 ignore next 3 */
    if (isMissing(error)) return undefined;
    /* v8 ignore next */
    throw fromErrno(error, "access");
  }
}

/**
 * Emits resolved entries depth-first, recursing into subdirectories.
 *
 * @param {readonly (WalkEntry | undefined)[]} resolved
 * @param {number} depth
 * @param {number} maxDepth
 * @param {WalkOptions} options
 * @returns {AsyncGenerator<WalkEntry>}
 */
async function* walkResolved(
  resolved: readonly (WalkEntry | undefined)[],
  depth: number,
  maxDepth: number,
  options: WalkOptions,
): AsyncGenerator<WalkEntry> {
  for (const entry of resolved) {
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
 * Streams the entries of one directory and its subdirectories.
 * @primary
 *
 * @param {string} current
 * @param {number} depth
 * @param {number} maxDepth
 * @param {WalkOptions} options
 * @returns {AsyncGenerator<WalkEntry>}
 */
export async function* walkAt(
  current: string,
  depth: number,
  maxDepth: number,
  options: WalkOptions,
): AsyncGenerator<WalkEntry> {
  assertNotAborted(options.signal);
  const visible: Dirent<string>[] = await readVisibleEntries(
    () : Promise<Dirent<string>[]> => fs.readdir(current, { withFileTypes: true }),
    options,
  );
  const stat: StatReader = (full: string, follow: boolean): Promise<Stats> => (follow ? fs.stat(full) : fs.lstat(full));
  const resolved: (WalkEntry | undefined)[] = await mapLimit(
    visible,
    Math.max(1, options.concurrency ?? 1),
    (dirent: Dirent<string>): Promise<WalkEntry | undefined> => statEntry(
      current,
      dirent,
      options,
      stat,
    ),
    options.signal,
  );
  yield* walkResolved(
    resolved,
    depth,
    maxDepth,
    options,
  );
}

/**
 * Interleaves resolved entries with their subtrees, keeping depth-first order.
 *
 * @param {readonly (WalkEntry | undefined)[]} resolved
 * @param {readonly (WalkEntry[] | undefined)[]} subtrees
 * @returns {WalkEntry[]}
 */
function mergeSubtrees(
  resolved: readonly (WalkEntry | undefined)[],
  subtrees: readonly (WalkEntry[] | undefined)[],
): WalkEntry[] {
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

/**
 * Collects the entries of one directory and its subdirectories.
 *
 * @param {string} current
 * @param {number} depth
 * @param {number} maxDepth
 * @param {WalkOptions} options
 * @param {<T>(fn: () => Promise<T>) => Promise<T>} gate
 * @returns {Promise<WalkEntry[]>}
 */
export async function walkDir(
  current: string,
  depth: number,
  maxDepth: number,
  options: WalkOptions,
  gate: <T>(fn: () => Promise<T>) => Promise<T>,
): Promise<WalkEntry[]> {
  assertNotAborted(options.signal);
  const visible: Dirent<string>[] = await readVisibleEntries(
    () : Promise<Dirent<string>[]> => gate(() : Promise<Dirent<string>[]> => fs.readdir(current, { withFileTypes: true })),
    options,
  );
  const stat: StatReader = (full: string, follow: boolean): Promise<Stats> => gate(() : Promise<Stats> => (follow ? fs.stat(full) : fs.lstat(full)));
  const resolved: (WalkEntry | undefined)[] = await Promise.all(
    visible.map((dirent: Dirent<string>): Promise<WalkEntry | undefined> => statEntry(
      current,
      dirent,
      options,
      stat,
    )),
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
  return mergeSubtrees(resolved, subtrees);
}
