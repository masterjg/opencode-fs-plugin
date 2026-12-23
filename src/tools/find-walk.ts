import * as path from 'node:path';
import type {
  FileStats,
  Input,
  Match,
  Scan,
} from './find-types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { matches } from './find-match.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { ZERO } from '../core/numbers.js';

/**
 * Filter walked entries by depth and predicates.
 *
 * @param walkEntries - Walked entries.
 * @param root - Scan root.
 * @param scan - Run context, tool input and resolved predicates.
 * @returns Matching entries.
 */
const walkedMatches = async (
  walkEntries: DeepReadonly<WalkEntry[]>,
  root: string,
  scan: DeepReadonly<Scan>,
): Promise<Match[]> => {
  const found: Match[] = [];
  await eachSequential(walkEntries, async (entry): Promise<void> => {
    const depth: number = path.relative(root, entry.path).split(path.sep).length;
    if (typeof scan.input.minDepth !== 'undefined' && depth < scan.input.minDepth) {
      return;
    }
    if (await matches(
      entry.path,
      entry.stats,
      scan,
    )) {
      found.push({
        depth,
        full: entry.path,
        isRoot: false,
        requested: entry.path,
        root,
        stats: entry.stats,
      });
    }
  });
  return found;
};

/**
 * Stats a scan root, following symlinks when requested.
 *
 * @param ctx - Run context.
 * @param input - Parsed find input.
 * @param target - Resolved root target.
 * @param requested - Requested path.
 * @returns The root stats.
 */
const rootStatsFor = async function rootStatsFor(
  ctx: DeepReadonly<Scan['ctx']>,
  input: DeepReadonly<Input>,
  target: DeepReadonly<ResolvedTarget>,
  requested: string,
): Promise<FileStats> {
  return input.follow ?? false
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
};

const rootOnlyMatch = async function rootOnlyMatch(
  scan: DeepReadonly<Scan>,
  target: DeepReadonly<ResolvedTarget>,
  rootStats: DeepReadonly<FileStats>,
  requested: string,
): Promise<Match[]> {
  const rootMatch: Match = {
    depth: ZERO,
    full: target.full,
    isRoot: true,
    requested,
    root: target.full,
    stats: rootStats,
  };
  return await matches(
    target.full,
    rootStats,
    scan,
  )
    ? [rootMatch]
    : [];
};

const walkOptions = (scan: DeepReadonly<Scan>): {
  readonly concurrency: number;
  readonly followSymlinks: boolean;
  readonly includeHidden: boolean;
  readonly maxDepth?: number;
  readonly recursive: boolean;
  readonly signal: AbortSignal;
} => ({
  concurrency: scan.ctx.concurrency,
  followSymlinks: scan.input.follow ?? false,
  includeHidden: true,
  recursive: true,
  ...typeof scan.input.maxDepth === 'undefined' ? {} : { maxDepth: scan.input.maxDepth },
  signal: scan.ctx.signal,
});

/**
 * Walk one starting path and collect its matches.
 *
 * @param scan - Run context, tool input and resolved predicates.
 * @param requested - Requested root path.
 * @returns Matches below the root.
 */
export const scanRoot = async function scanRoot(scan: DeepReadonly<Scan>, requested: string): Promise<Match[]> {
  const { ctx, input } = scan;
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
  await ctx.permission.assert([{ boundary: target.full, target }]);
  const rootStats: FileStats = await rootStatsFor(
    ctx,
    input,
    target,
    requested,
  );
  if (!rootStats.isDirectory() || input.maxDepth === ZERO) {
    return await rootOnlyMatch(
      scan,
      target,
      rootStats,
      requested,
    );
  }
  const walkEntries: WalkEntry[] = await walkAll(
    target.full,
    walkOptions(scan),
  );
  return await walkedMatches(
    walkEntries,
    target.full,
    scan,
  );
};
