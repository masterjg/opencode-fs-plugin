import type { BigIntStats, Stats } from 'node:fs';
import type {
  Input,
  Target,
  TargetSearch,
} from './grep-types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import picomatch from 'picomatch';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';
import { ZERO } from '../core/numbers.js';

/** Build the include/exclude name filter. @param input - Tool input. @returns Name predicate. */
export const buildFilter = function buildFilter(input: DeepReadonly<Input>): (file: string) => boolean {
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

/**
 * Resolve and permission-check one requested path.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested path.
 * @returns Resolved target, or undefined when suppressed.
 */
const resolvePathTarget = async (
  search: DeepReadonly<TargetSearch>,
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

/**
 * Assert read access for one resolved target.
 *
 * @param ctx - Run context.
 * @param target - Resolved target.
 * @param stats - Target stats.
 * @returns Resolves once the permission gate passes.
 */
const assertTargetAccess = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<ResolvedTarget>,
  stats: DeepReadonly<Stats | BigIntStats>,
): Promise<void> => {
  await ctx.permission.assert([
    { boundary: ctx.sandbox.boundaryFor(target.full, stats.isDirectory() ? 'directory' : 'file'), target },
  ]);
};

/**
 * Walk one directory and return the included regular files.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested directory path.
 * @param resolvedFull - Resolved directory path.
 * @returns File targets.
 */
const directoryTargets = async (
  search: DeepReadonly<TargetSearch>,
  requested: string,
  resolvedFull: string,
): Promise<Target[]> => {
  const {
    ctx,
    input,
    isIncluded,
  } = search;
  if (!(input.recursive ?? false)) {
    throw new FsError(`"${requested}" is a directory; recursive is required.`, 'not-file');
  }
  const walkOptions = {
    concurrency: ctx.concurrency,
    includeHidden: true,
    signal: ctx.signal,
  };
  const walkEntries: WalkEntry[] = await walkAll(resolvedFull, walkOptions);
  return walkEntries
    .filter((entry: DeepReadonly<WalkEntry>): boolean => entry.stats.isFile() && isIncluded(entry.path))
    .map((entry: DeepReadonly<WalkEntry>): Target => ({ full: entry.path, requested: entry.path }));
};

/**
 * Collect the search targets contributed by one requested path.
 *
 * @param search - Resolved context and name predicate.
 * @param requested - Requested path.
 * @returns Targets for this path.
 */
const targetsForPath = async (search: DeepReadonly<TargetSearch>, requested: string): Promise<Target[]> => {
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

/**
 * Expand the requested paths into the files to search.
 *
 * @param search - Resolved context and name predicate.
 * @param paths - Requested paths.
 * @returns Search targets in input order.
 */
export const resolveTargets = async (
  search: DeepReadonly<TargetSearch>,
  paths: DeepReadonly<string[]>,
): Promise<Target[]> => {
  const targets: Target[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    targets.push(...await targetsForPath(search, requested));
  });
  return targets;
};
