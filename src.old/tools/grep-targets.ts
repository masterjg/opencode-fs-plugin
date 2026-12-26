import type { BigIntStats, Stats } from 'node:fs';
import type {
  Input,
  Target,
  TargetSearch,
} from './grep-types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { Ctx } from '../core/types.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import picomatch from 'picomatch';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';

export const buildFilter = function buildFilter(input: Ro<Input>): (file: string) => boolean {
  const includePatterns: readonly string[] | undefined = input.include;
  const excludePatterns: readonly string[] | undefined = input.exclude;
  const include: picomatch.Matcher | undefined
    = typeof includePatterns !== 'undefined' && includePatterns.length > ZERO
      ? picomatch([...includePatterns], { basename: true, dot: true })
      : NO_VALUE;
  const exclude: picomatch.Matcher | undefined
    = typeof excludePatterns !== 'undefined' && excludePatterns.length > ZERO
      ? picomatch([...excludePatterns], { basename: true, dot: true })
      : NO_VALUE;
  return (file: string): boolean => (typeof include === 'undefined' || include(file)) && !(exclude?.(file) ?? false);
};
const resolvePathTarget = async (
  search: Ro<TargetSearch>,
  requested: string,
): Promise<{ stats: Stats | BigIntStats; target: ResolvedTarget } | undefined> => {
  let target: ResolvedTarget;
  try {
    target = await search.ctx.sandbox.resolveFollow(requested);
  } catch (error: unknown) {
    if (search.input.noMessages ?? false) {
      return NO_VALUE;
    }
    throw error;
  }
  return { stats: await search.ctx.sandbox.lstat(target.full, requested), target };
};
const assertTargetAccess = async function assertTargetAccess(
  ctx: Ctx,
  target: Ro<ResolvedTarget>,
  stats: Ro<Stats | BigIntStats>,
): Promise<void> {
  const boundary: string = ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? 'directory' : 'file');
  await ctx.permission.assert([{ boundary, target }]);
};
const directoryTargets = async (
  search: Ro<TargetSearch>,
  requested: string,
  resolvedFull: string,
): Promise<Target[]> => {
  const { ctx, ...remainder1 } = search;
  const { input, isIncluded } = remainder1;
  if (!(input.recursive ?? false)) {
    throw new FsError(`"${requested}" is a directory; recursive is required.`, 'not-file');
  }
  const walkOptions = { ...{ concurrency: ctx.concurrency, includeHidden: true }, ...{ signal: ctx.signal } };
  const walkEntries: WalkEntry[] = await walkAll(resolvedFull, walkOptions);
  return walkEntries
    .filter((entry: Ro<WalkEntry>): boolean => entry.stats.isFile() && isIncluded(entry.path))
    .map((entry: Ro<WalkEntry>): Target => ({ full: entry.path, requested: entry.path }));
};
const targetsForPath = async (search: Ro<TargetSearch>, requested: string): Promise<Target[]> => {
  const resolved: { stats: Stats | BigIntStats; target: ResolvedTarget } | undefined = await resolvePathTarget(
    search,
    requested,
  );
  if (typeof resolved === 'undefined') {
    return [];
  }
  await assertTargetAccess(
    search.ctx,
    resolved.target,
    resolved.stats,
  );
  if (resolved.stats.isDirectory()) {
    return await directoryTargets(
      search,
      requested,
      resolved.target.full,
    );
  }
  return search.isIncluded(resolved.target.full) ? [{ full: resolved.target.full, requested }] : [];
};
export const resolveTargets = async (search: Ro<TargetSearch>, paths: Ro<string[]>): Promise<Target[]> => {
  const targets: Target[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    targets.push(...await targetsForPath(search, requested));
  });
  return targets;
};
