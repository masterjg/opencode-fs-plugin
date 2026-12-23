import * as path from 'node:path';
import type {
  FileStats,
  Input,
  Match,
  MatchAction,
  Scan,
} from './find-types.js';
import {
  matches,
  type Patterns,
  renderMatch,
} from './find-match.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import { walkAll, type WalkEntry } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import picomatch from 'picomatch';
import type { ResolvedTarget } from '../core/sandbox.js';
import { rmTool } from './rm.js';
import { trashTool } from './trash.js';
import { ZERO } from '../core/numbers.js';

/** Reject action combinations that the tool does not support. @param input - Parsed find input. @param action - Requested action. @returns */
const hasPrintModifier = function hasPrintModifier(input: DeepReadonly<Input>): boolean {
  return typeof input.printf !== 'undefined' || (input.print0 ?? false);
};

export const assertActionCombination = (input: DeepReadonly<Input>, action: MatchAction): void => {
  if (action !== 'print' && hasPrintModifier(input)) {
    throw new FsError('find action delete/trash cannot be combined with printf or print0.', 'invalid');
  }
  if ((input.recursive ?? false) && action !== 'delete') {
    throw new FsError('find recursive requires action: delete.', 'invalid');
  }
};

/** Compile an optional glob predicate. @param pattern - Glob, or undefined when unused. @param options - Picomatch options. @returns Matcher, or undefined. */
type GlobOptions = DeepReadonly<{
  basename?: boolean;
  bash?: boolean;
  dot: boolean;
  nocase?: boolean;
}>;
const globFor = (pattern: string | undefined, options: GlobOptions): ((value: string) => boolean) | undefined => {
  if (typeof pattern === 'undefined') {
    return NO_VALUE;
  }
  return picomatch(pattern, { ...options });
};

/** Compile every name, path and regex predicate once. @param input - Parsed find input. @returns The predicate bundle. */
export const buildPatterns = (input: DeepReadonly<Input>): Patterns => ({
  fstype: input.fstype,
  fstypeCache: new Map(),

  // GNU find lets `*` cross path separators in `-path`.
  ilnameMatch: globFor(input.ilname, { dot: true, nocase: true }),
  inameMatch: globFor(input.iname, { dot: true, nocase: true }),
  iregex: typeof input.iregex === 'undefined' ? NO_VALUE : new RegExp(input.iregex, 'iu'),
  lnameMatch: globFor(input.lname, { dot: true }),
  nameMatch: globFor(input.name, { dot: true }),
  pathMatch: globFor(input.pathPattern, { bash: true, dot: true }),
  regex: typeof input.regex === 'undefined' ? NO_VALUE : new RegExp(input.regex, 'u'),
});

/** Filter walked entries by depth and predicates. @param walkEntries - Walked entries. @param root - Scan root. @param scan - Run context, tool input and resolved predicates. @returns Matching entries. */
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

/** Walk one starting path and collect its matches. @param scan - Run context, tool input and resolved predicates. @param requested - Requested root path. @returns Matches below the root. */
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
  const walkEntries: WalkEntry[] = await walkAll(target.full, {
    followSymlinks: input.follow ?? false,
    recursive: true,
    ...typeof input.maxDepth === 'undefined' ? {} : { maxDepth: input.maxDepth },
    concurrency: ctx.concurrency,
    includeHidden: true,
    signal: ctx.signal,
  });
  return await walkedMatches(
    walkEntries,
    target.full,
    scan,
  );
};

/** Deduplicate matches and order them deepest-first for removal. @param found - Matched entries. @returns Unique removal targets. */
const removalTargets = (found: DeepReadonly<Match[]>): Match[] => {
  const targets: Match[] = found
    .filter((match: DeepReadonly<Match>): boolean => !(match.isRoot && match.stats.isDirectory()))
    .sort((left: DeepReadonly<Match>, right: DeepReadonly<Match>): number => {
      const depthOrder: number = right.depth - left.depth;
      return depthOrder === ZERO ? left.full.localeCompare(right.full) : depthOrder;
    });
  return [...new Map(targets.map((match: DeepReadonly<Match>): [string, Match] => [match.full, match])).values()];
};

/** Delete or trash the matched entries through the sibling tools. @param request - Scan, matched entries and the delete or trash action. @returns Action result. */
export const applyAction = async ({
  scan,
  found,
  action,
}: DeepReadonly<
  Readonly<{
    action: MatchAction;
    found: Match[];
    scan: Scan;
  }>
>): Promise<ToolResult> => {
  const { ctx, input } = scan;
  const unique: Match[] = removalTargets(found);
  if (unique.length === ZERO) {
    return textResult('', {
      action,
      found: found.length,
      ...action === 'delete' ? { removed: [] } : { trashed: [] },
    });
  }
  const pathsToChange: string[] = unique.map((match: DeepReadonly<Match>): string => match.full);
  const gated: RunContext = { ...ctx, permission: ctx.permissionFor(action === 'delete' ? 'fs_rm' : 'fs_trash') };
  const result: ToolResult
    = action === 'delete'
      ? await rmTool.run(
        gated,
        {
          force: true,
          paths: pathsToChange,
          recursive: input.recursive ?? false,
        },
        {},
      )
      : await trashTool.run(
        gated,
        { paths: pathsToChange },
        {},
      );
  return textResult('', {
    action,
    found: found.length,
    ...result.metadata,
  });
};

/** Render every match through the printf formatter. @param found - Matched entries. @param scan - Run context, tool input and resolved predicates. @returns Rendered and optionally sorted output lines. */
export const renderResults = async (found: DeepReadonly<Match[]>, scan: DeepReadonly<Scan>): Promise<string[]> => {
  const results: string[] = [];
  await eachSequential(found, async (match): Promise<void> => {
    results.push(
      await renderMatch({
        depth: match.depth,
        display: match.requested,
        full: match.full,
        input: scan.input,
        patterns: scan.patterns,
        root: match.root,
        stats: match.stats,
      }),
    );
  });
  if (scan.input.sort ?? true) {
    results.sort((left: string, right: string): number => left.localeCompare(right));
  }
  return results;
};

/** Join rendered matches with the requested terminator. @param results - Rendered matches. @param input - Parsed find input. @returns The find result. */
export const printResults = (results: DeepReadonly<string[]>, input: DeepReadonly<Input>): ToolResult => {
  if (typeof input.printf !== 'undefined') {
    return textResult(results.join(''), { found: results.length });
  }
  const separator: '\n' | '\0' = input.print0 ?? false ? '\0' : '\n';
  return textResult(results.length === ZERO ? '' : results.join(separator) + separator, { found: results.length });
};
