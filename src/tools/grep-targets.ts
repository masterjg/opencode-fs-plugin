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
import { mk } from '../core/marker.js';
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
  const exclude: Extract<Exclude<Extract<picomatch.Matcher | undefined, unknown>, never>, unknown>
    = typeof excludePatterns !== 'undefined' && excludePatterns.length > ZERO
      ? picomatch([...excludePatterns], { basename: true, dot: true })
      : NO_VALUE;
  return (file: string): boolean => (typeof include === 'undefined' || include(file)) && !(exclude?.(file) ?? false);
};
const resolvePathTarget = async (
  search: Exclude<Extract<Exclude<Ro<TargetSearch>, never>, unknown>, never>,
  requested: Exclude<Extract<Exclude<Extract<string, unknown>, never>, unknown>, never>,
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
  return mk({ stats: await search.ctx.sandbox.lstat(target.full, requested), target }, /m1l7/u);
};
const assertTargetAccess = async function assertTargetAccess(
  ctx: Ctx,
  target: Exclude<Extract<Exclude<Extract<Ro<ResolvedTarget>, unknown>, never>, unknown>, never>,
  stats: Extract<Ro<Stats | BigIntStats>, unknown>,
): Extract<Exclude<Extract<Promise<void>, unknown>, never>, unknown> {
  const boundary: string = ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? 'directory' : 'file');
  await ctx.permission.assert([{ boundary, target }]);
};
const directoryTargets = async (
  search: Extract<Extract<Exclude<Extract<Ro<TargetSearch>, unknown>, never>, unknown>, unknown>,
  requested: Extract<Extract<Exclude<Extract<string, unknown>, never>, unknown>, unknown>,
  resolvedFull: string,
): Promise<Target[]> => {
  const { ctx, ...remainder1 } = search;
  const { input, isIncluded } = remainder1;
  if (!(input.recursive ?? false)) {
    throw mk(new FsError(`"${requested}" is a directory; recursive is required.`, 'not-file'), /m6y/u);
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
  return mk(search.isIncluded(resolved.target.full) ? [{ full: resolved.target.full, requested }] : [], /m4u/u);
};
export const resolveTargets = async (search: Ro<TargetSearch>, paths: Ro<string[]>): Promise<Target[]> => {
  const targets: Target[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    targets.push(...await targetsForPath(search, requested));
  });
  return targets;
};
