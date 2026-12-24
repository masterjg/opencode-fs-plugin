import * as path from 'node:path';
import type {
  FileStats,
  Input,
  Match,
  Scan,
} from './find-types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import { eachSequential } from '../core/sequential.js';
import { matches } from './find-match.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';
const walkedMatches = async (walkEntries: Ro<WalkEntry[]>, root: string, scan: Ro<Scan>): Promise<Match[]> => {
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
        ...{ depth, full: entry.path },
        ...{ isRoot: false, requested: entry.path },
        ...{ root, stats: entry.stats },
      });
    }
  });
  return found;
};
type RootStatsContext = Ro<Scan['ctx']>;
const rootStatsFor = async function rootStatsFor(
  ctx: RootStatsContext,
  input: Ro<Input>,
  target: Ro<ResolvedTarget>,
  requested: string,
): Promise<FileStats> {
  return input.follow ?? false
    ? await ctx.sandbox.stat(target.full, requested)
    : await ctx.sandbox.lstat(target.full, requested);
};
const rootOnlyMatch = async function rootOnlyMatch(
  scan: Ro<Scan>,
  target: Ro<ResolvedTarget>,
  rootStats: Ro<FileStats>,
  requested: string,
): Promise<Match[]> {
  const rootMatch: Match = {
    ...{ depth: ZERO, full: target.full },
    ...{ isRoot: true, requested },
    ...{ root: target.full, stats: rootStats },
  };
  return await matches(
    target.full,
    rootStats,
    scan,
  )
    ? [rootMatch]
    : [];
};
const walkOptions = (scan: Ro<Scan>): {
  readonly concurrency: number;
  readonly followSymlinks: Exclude<Extract<Exclude<Extract<boolean, unknown>, never>, unknown>, never>;
  readonly includeHidden: boolean;
  readonly maxDepth?: Extract<number, unknown>;
  readonly recursive: boolean;
  readonly signal: Extract<AbortSignal, unknown>;
} => ({
  concurrency: scan.ctx.concurrency,
  followSymlinks: scan.input.follow ?? false,
  includeHidden: true,
  recursive: true,
  ...typeof scan.input.maxDepth === 'undefined' ? {} : { maxDepth: scan.input.maxDepth },
  signal: scan.ctx.signal,
});
export const scanRoot = async function scanRoot(scan: Ro<Scan>, requested: string): Promise<Match[]> {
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
  const walkEntries: WalkEntry[] = await walkAll(target.full, walkOptions(scan));
  return await walkedMatches(
    walkEntries,
    target.full,
    scan,
  );
};
