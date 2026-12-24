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
import type { Ctx } from '../core/types.js';
import type { Input } from './du-schema.js';
import type { Ro } from '../core/readonly.js';
export interface Row {
  bytes: number;
  path: string;
}
export interface WalkUsage {
  readonly local: Row[];
  readonly total: number;
}
export const rootStatsFor = async (
  ctx: Ctx,
  follow: boolean,
  full: string,
  requested: string,
): Promise<Stats | BigIntStats> => {
  if (follow) {
    return await ctx.sandbox.stat(full, requested);
  }
  return await ctx.sandbox.lstat(full, requested);
};
export const usage = (stats: Ro<Awaited<ReturnType<typeof fs.lstat>>>, seen: Ro<Set<string>>): number => {
  if (!stats.isDirectory() && num(stats.nlink) > ONE) {
    const key: string = `${String(num(stats.dev))}:${String(num(stats.ino))}`;
    if (seen.has(key)) {
      return ZERO;
    }
    seen.add(key);
  }
  return num(stats.blocks) * NUMBER_512;
};
const withinDevice = function withinDevice(input: Ro<Input>, entry: Ro<WalkEntry>, rootDev: number): boolean {
  return !(input.oneFileSystem ?? false) || num(entry.stats.dev) === rootDev;
};
const shouldReportRow = function shouldReportRow(input: Ro<Input>, entry: Ro<WalkEntry>): boolean {
  return (input.all ?? false) || entry.stats.isDirectory();
};
const walkOptions = (
  ctx: Ctx,
  input: Ro<Input>,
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
export const walkUsage = async (
  ctx: Exclude<Extract<Ctx, unknown>, never>,
  input: Exclude<Extract<Ro<Input>, unknown>, never>,
  root: string,
  rootDev: number,
  seen: Ro<Set<string>>,
): Promise<WalkUsage> => {
  const walkEntries: WalkEntry[] = await walkAll(root, walkOptions(ctx, input));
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
