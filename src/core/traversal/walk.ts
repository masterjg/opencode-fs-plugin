import * as path from 'node:path';
import type { Dirent, Stats } from 'node:fs';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../errors.js';
import type { WalkEntry, WalkOptions } from '../fsutil.js';
import type { DeepReadonly } from '../readonly.js';
import { fs } from '../runtime.js';
import { NO_VALUE } from '../absent.js';
import { ONE } from '../numbers.js';

/** Reads a directory's entries for a walk. */
type DirReader = () => Promise<Dirent[]>;

type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * Throws the interrupted domain error when the signal has aborted.
 * @param signal - Optional cancellation signal.
 */
export const assertNotAborted = (signal: DeepReadonly<AbortSignal | undefined>): void => {
  if (signal?.aborted ?? false) {
    throw new FsError('Operation interrupted.', 'interrupted');
  }
};

/**
 * Reads a directory and drops hidden entries unless they are included.
 * @param read - Directory reader.
 * @param options - Walk options.
 * @returns Visible entries.
 */
const readVisibleEntries = async (read: DirReader, options: DeepReadonly<WalkOptions>): Promise<Dirent[]> => {
  let entries: Dirent[];
  try {
    entries = await read();
  } catch (error: unknown) {
    throw fromErrno(error, 'access');
  }
  return options.includeHidden ?? false
    ? entries
    : entries.filter((dirent: DeepReadonly<Dirent>): boolean => !dirent.name.startsWith('.'));
};

/**
 * Stats one path through the shared limiter.
 * @param gate - Syscall limiter.
 * @param full - Path to inspect.
 * @param follow - Whether to follow a final symlink.
 * @returns Entry stats.
 */
const statForGate = async (gate: Limiter, full: string, follow: boolean): Promise<Stats> => await gate(
  async (): Promise<Stats> => {
    if (follow) {
      return await fs.stat(full);
    }
    return await fs.lstat(full);
  },
);

/**
 * Stats one directory entry, dropping it when it disappeared.
 * @param current - Current directory path.
 * @param dirent - Directory entry.
 * @param options - Walk options.
 * @param gate - Syscall limiter.
 * @returns The walk entry, or undefined when it vanished.
 */
const statEntry = async (
  current: string,
  dirent: DeepReadonly<Dirent>,
  options: DeepReadonly<WalkOptions>,
  gate: Limiter,
): Promise<WalkEntry | undefined> => {
  const full: string = path.join(current, dirent.name);
  try {
    const stats: Stats = await statForGate(
      gate,
      full,
      options.followSymlinks ?? false,
    );
    return {
      name: dirent.name,
      path: full,
      stats,
    };
  } catch (error: unknown) {
    if (isMissing(error)) {
      return NO_VALUE;
    }
    throw fromErrno(error, 'access');
  }
};

/**
 * Interleaves resolved entries with their subtrees, keeping depth-first order.
 * @param resolved - Resolved entries.
 * @param subtrees - Child subtrees matched by index.
 * @returns Flattened entries in depth-first order.
 */
const mergeSubtrees = (
  resolved: DeepReadonly<readonly (WalkEntry | undefined)[]>,
  subtrees: DeepReadonly<readonly (WalkEntry[] | undefined)[]>,
): WalkEntry[] => {
  const output: WalkEntry[] = [];
  for (let index: number = 0; index < resolved.length; index += ONE) {
    const entry: WalkEntry | undefined = resolved[index];
    if (typeof entry === 'undefined') {
      continue;
    }
    output.push(entry);
    const subtree: DeepReadonly<WalkEntry[]> | undefined = subtrees[index];
    if (typeof subtree !== 'undefined') {
      output.push(...subtree);
    }
  }
  return output;
};

/**
 * Reads and stats the visible entries of one directory.
 * @param current - Directory path.
 * @param options - Walk options.
 * @param gate - Syscall limiter.
 * @returns Resolved entries in directory order.
 */
const resolveEntries = async (
  current: string,
  options: DeepReadonly<WalkOptions>,
  gate: Limiter,
): Promise<(WalkEntry | undefined)[]> => {
  const readDir = async (): Promise<Dirent[]> => await gate(
    async (): Promise<Dirent[]> => await fs.readdir(current, { withFileTypes: true }),
  );
  const visible: Dirent[] = await readVisibleEntries(readDir, options);
  return await Promise.all(
    visible.map(async (dirent: DeepReadonly<Dirent>): Promise<WalkEntry | undefined> => await statEntry(
      current,
      dirent,
      options,
      gate,
    )),
  );
};

export const walkDir = async (
  current: string,
  depth: number,
  maxDepth: number,
  options: DeepReadonly<WalkOptions>,
  gate: Limiter,
): Promise<WalkEntry[]> => {
  assertNotAborted(options.signal);
  const resolved: (WalkEntry | undefined)[] = await resolveEntries(
    current,
    options,
    gate,
  );
  const subtrees: readonly (WalkEntry[] | undefined)[] = await Promise.all(
    resolved.map(async (entry: DeepReadonly<WalkEntry | undefined>): Promise<WalkEntry[] | undefined> => {
      if (typeof entry === 'undefined' || depth + ONE >= maxDepth || !entry.stats.isDirectory()) {
        return NO_VALUE;
      }
      return await walkDir(
        entry.path,
        depth + ONE,
        maxDepth,
        options,
        gate,
      );
    }),
  );
  return mergeSubtrees(resolved, subtrees);
};
