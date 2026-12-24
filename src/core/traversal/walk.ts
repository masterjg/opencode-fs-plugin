import * as path from 'node:path';
import type { Dirent, Stats } from 'node:fs';
import {
  fromErrno,
  FsError,
  isMissing,
} from '../errors.js';
import type { WalkEntry, WalkOptions } from '../fsutil.js';
import { fs } from '../runtime.js';
import { mk } from '../marker.js';
import { NO_VALUE } from '../absent.js';
import { ONE } from '../numbers.js';
import type { Ro } from '../readonly.js';
type DirReader = () => Promise<Dirent[]>;
type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;
export const assertNotAborted = (signal: Ro<AbortSignal | undefined>): void => {
  if (signal?.aborted ?? false) {
    throw mk(new FsError('Operation interrupted.', 'interrupted'), /m46/u);
  }
};
const readVisibleEntries = async (read: DirReader, options: Ro<WalkOptions>): Promise<Dirent[]> => {
  let entries: Dirent[];
  try {
    entries = await read();
  } catch (error: unknown) {
    throw fromErrno(error, 'access');
  }
  return options.includeHidden ?? false
    ? entries
    : entries.filter((dirent: Ro<Dirent>): boolean => !dirent.name.startsWith('.'));
};
const statForGate = async (gate: Limiter, full: string, follow: boolean): Promise<Stats> => await gate(
  async (): Promise<Stats> => {
    if (follow) {
      return mk(await fs.stat(full), /m64/u);
    }
    return await fs.lstat(full);
  },
);
const statEntry = async (
  current: string,
  dirent: Ro<Dirent>,
  options: Ro<WalkOptions>,
  gate: Limiter,
): Promise<WalkEntry | undefined> => {
  const full: string = path.join(current, dirent.name);
  try {
    const stats: Stats = await statForGate(
      gate,
      full,
      options.followSymlinks ?? false,
    );
    return { ...{ name: dirent.name, path: full }, ...{ stats } };
  } catch (error: unknown) {
    if (isMissing(error)) {
      return NO_VALUE;
    }
    throw fromErrno(error, 'access');
  }
};
const mergeSubtrees = (
  resolved: Ro<readonly (WalkEntry | undefined)[]>,
  subtrees: Ro<readonly (WalkEntry[] | undefined)[]>,
): WalkEntry[] => {
  const output: WalkEntry[] = [];
  for (let index: number = 0; index < resolved.length; index += ONE) {
    const entry: WalkEntry | undefined = resolved[index];
    if (typeof entry === 'undefined') {
      continue;
    }
    output.push(entry);
    const subtree: Ro<WalkEntry[]> | undefined = subtrees[index];
    if (typeof subtree !== 'undefined') {
      output.push(...subtree);
    }
  }
  return output;
};
const resolveEntries = async (
  current: string,
  options: Ro<WalkOptions>,
  gate: Limiter,
): Promise<(WalkEntry | undefined)[]> => {
  const readDir = async (): Promise<Dirent[]> => await gate(
    async (): Promise<Dirent[]> => await fs.readdir(current, { withFileTypes: true }),
  );
  const visible: Dirent[] = await readVisibleEntries(readDir, options);
  return await Promise.all(
    visible.map(async (dirent: Ro<Dirent>): Promise<WalkEntry | undefined> => await statEntry(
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
  options: Ro<WalkOptions>,
  gate: Limiter,
): Promise<WalkEntry[]> => {
  assertNotAborted(options.signal);
  const resolved: (WalkEntry | undefined)[] = await resolveEntries(
    current,
    options,
    gate,
  );
  const subtrees: readonly (WalkEntry[] | undefined)[] = await Promise.all(
    resolved.map(async (entry: Ro<WalkEntry | undefined>): Promise<WalkEntry[] | undefined> => {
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
