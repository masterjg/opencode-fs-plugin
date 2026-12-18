import * as path from "node:path";
import type { Dirent, Stats } from "node:fs";
import { fromErrno, FsError, isMissing } from "../errors.js";
import type { WalkEntry, WalkOptions } from "../fsutil.js";
import type { DeepReadonly } from "../readonly.js";
import { fs } from "../runtime.js";
import { NO_VALUE } from "../absent.js";
import { ONE } from "../numbers.js";

/** Reads a directory's entries for a walk. */
type DirReader = () => Promise<Dirent[]>;

/** Stats one walk entry, following a symlink when asked. */
type StatReader = (full: string, follow: boolean) => Promise<Stats>;

/**
 * Throws the interrupted domain error when the signal has aborted.
 *
 * @param signal -
 */
export const assertNotAborted = function assertNotAborted(signal: DeepReadonly<AbortSignal | undefined>): void {
  if ((signal?.aborted ?? false)) {throw new FsError("Operation interrupted.", "interrupted");}
};

/**
 * Reads a directory and drops hidden entries unless they are included.
 *
 * @param read -
 * @param options -
 * @returns
 */
const readVisibleEntries = async function readVisibleEntries(read: DirReader, options: DeepReadonly<WalkOptions>): Promise<Dirent[]> {
  let entries: Dirent[];
  try {
    entries = await read();
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
  return (options.includeHidden ?? false) ? entries : entries.filter((dirent: DeepReadonly<Dirent>) : boolean => !dirent.name.startsWith("."));
};

/**
 * Stats one directory entry, dropping it when it disappeared.
 *
 * @param current -
 * @param dirent -
 * @param options -
 * @param stat -
 * @returns
 */
const statEntry = async function statEntry(
  current: string,
  dirent: DeepReadonly<Dirent>,
  options: DeepReadonly<WalkOptions>,
  stat: StatReader,
): Promise<WalkEntry | undefined> {
  const full: string = path.join(current, dirent.name);
  try {
    const stats: Stats = await stat(full, options.followSymlinks ?? false);
    return {
      name: dirent.name,
      path: full,
      stats,
    };
  } catch (error: unknown) {
    if (isMissing(error)) {return NO_VALUE;}
    throw fromErrno(error, "access");
  }
};

/**
 * Interleaves resolved entries with their subtrees, keeping depth-first order.
 *
 * @param resolved -
 * @param subtrees -
 * @returns
 */
const mergeSubtrees = function mergeSubtrees(
  resolved: DeepReadonly<readonly (WalkEntry | undefined)[]>,
  subtrees: DeepReadonly<readonly (WalkEntry[] | undefined)[]>,
): WalkEntry[] {
  const output: WalkEntry[] = [];
  for (let index: number = 0; index < resolved.length; index += ONE) {
    const entry: WalkEntry | undefined = resolved[index];
    if (typeof entry === "undefined") {continue;}
    output.push(entry);
    const subtree: DeepReadonly<WalkEntry[]> | undefined = subtrees[index];
    if (typeof subtree !== "undefined") {output.push(...subtree);}
  }
  return output;
};

/**
 * Collects the entries of one directory and its subdirectories.
 *
 * @param current -
 * @param depth -
 * @param maxDepth -
 * @param options -
 * @param gate -
 * @returns
 */
/**
 * Reads and stats the visible entries of one directory.
 *
 * @param current - Directory path.
 * @param options - Walk options.
 * @param gate - Syscall limiter.
 * @param stat - Entry stat reader.
 * @returns Resolved entries in directory order.
 */
const resolveEntries = async function resolveEntries(
  current: string,
  options: DeepReadonly<WalkOptions>,
  gate: <T>(fn: () => Promise<T>) => Promise<T>,
  stat: StatReader,
): Promise<(WalkEntry | undefined)[]> {
  const visible: Dirent[] = await readVisibleEntries(
    async () : Promise<Dirent[]> => await gate(async () : Promise<Dirent[]> => await fs.readdir(current, { withFileTypes: true })),
    options,
  );
  return await Promise.all(visible.map(async (dirent: DeepReadonly<Dirent>): Promise<WalkEntry | undefined> => await statEntry(current, dirent, options, stat)));
};

export const walkDir = async function walkDir(
  current: string,
  depth: number,
  maxDepth: number,
  options: DeepReadonly<WalkOptions>,
  gate: <T>(fn: () => Promise<T>) => Promise<T>,
): Promise<WalkEntry[]> {
  assertNotAborted(options.signal);
  const stat: StatReader = async (full: string, follow: boolean): Promise<Stats> => await gate(async () : Promise<Stats> => (follow ? await fs.stat(full) : await fs.lstat(full)));
  const resolved: (WalkEntry | undefined)[] = await resolveEntries(current, options, gate, stat);
  const subtrees: readonly (WalkEntry[] | undefined)[] = await Promise.all(
    resolved.map(async (entry: DeepReadonly<WalkEntry | undefined>): Promise<WalkEntry[] | undefined> =>
      typeof entry === "undefined" || depth + ONE >= maxDepth || !entry.stats.isDirectory()
        ? NO_VALUE
        : await walkDir(entry.path, depth + ONE, maxDepth, options, gate),
    ),
  );
  return mergeSubtrees(resolved, subtrees);
};
