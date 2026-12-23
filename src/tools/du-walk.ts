import type * as fs from 'node:fs/promises';
import type { BigIntStats, Stats } from 'node:fs';
import {
  num,
  walkAll,
  type WalkEntry,
} from '../core/fsutil.js';
import {
  NUMBER_512,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { Input } from './du-schema.js';
import type { RunContext } from '../core/types.js';

export interface Row {
  bytes: number;
  path: string;
}

export interface WalkUsage {
  readonly local: Row[];
  readonly total: number;
}

/**
 * Stats a measurement root, following its final symlink when asked.
 *
 * @param ctx - Run context.
 * @param follow - Whether to follow the final symlink.
 * @param full - Resolved absolute path.
 * @param requested - Path as requested by the caller.
 * @returns The root statistics.
 */
export const rootStatsFor = async (
  ctx: DeepReadonly<RunContext>,
  follow: boolean,
  full: string,
  requested: string,
): Promise<Stats | BigIntStats> => {
  if (follow) {
    return await ctx.sandbox.stat(full, requested);
  }
  return await ctx.sandbox.lstat(full, requested);
};

/**
 * Computes the allocated size of one entry, counting a hard link once.
 *
 * @param stats - Entry statistics.
 * @param seen - Hard-link identities already counted.
 * @returns The allocated bytes, or zero for an already counted link.
 */
export const usage = (
  stats: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>>>,
  seen: DeepReadonly<Set<string>>,
): number => {
  if (!stats.isDirectory() && num(stats.nlink) > ONE) {
    const key: string = `${String(num(stats.dev))}:${String(num(stats.ino))}`;
    if (seen.has(key)) {
      return ZERO;
    }
    seen.add(key);
  }
  return num(stats.blocks) * NUMBER_512;
};

const withinDevice = function withinDevice(
  input: DeepReadonly<Input>,
  entry: DeepReadonly<WalkEntry>,
  rootDev: number,
): boolean {
  return !(input.oneFileSystem ?? false) || num(entry.stats.dev) === rootDev;
};

const shouldReportRow = function shouldReportRow(input: DeepReadonly<Input>, entry: DeepReadonly<WalkEntry>): boolean {
  return (input.all ?? false) || entry.stats.isDirectory();
};

const walkOptions = (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): {
  readonly concurrency: number;
  readonly followSymlinks: boolean;
  readonly includeHidden: boolean;
  readonly maxDepth?: number;
  readonly recursive: boolean;
  readonly signal: AbortSignal;
} => ({
  concurrency: ctx.concurrency,
  followSymlinks: input.follow ?? false,
  includeHidden: true,
  recursive: true,
  ...typeof input.maxDepth === 'undefined' ? {} : { maxDepth: input.maxDepth },
  signal: ctx.signal,
});

/**
 * Walks one directory tree and accumulates entry usage.
 *
 * @param ctx - Run context.
 * @param input - Validated tool input.
 * @param root - Resolved absolute root.
 * @param rootDev - Device id of the measurement root.
 * @param seen - Hard-link identities already counted.
 * @returns The local rows and the measured total.
 */
export const walkUsage = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  root: string,
  rootDev: number,
  seen: DeepReadonly<Set<string>>,
): Promise<WalkUsage> => {
  const walkEntries: WalkEntry[] = await walkAll(
    root,
    walkOptions(ctx, input),
  );
  const local: Row[] = [];
  let total: number = 0;
  for (const entry of walkEntries) {
    if (!withinDevice(
      input,
      entry,
      rootDev,
    )) {
      continue;
    }
    const bytes: number = usage(entry.stats, seen);
    total += bytes;
    if (shouldReportRow(input, entry)) {
      local.push({ bytes, path: entry.path });
    }
  }
  return { local, total };
};
