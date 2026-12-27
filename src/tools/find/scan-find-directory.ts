import * as path from 'node:path';
import type { FindDirectoryScanner } from './find-directory-scanner.js';
import type { FindEntry } from './find-entry.js';
import type { FindEntryChecker } from './find-entry-checker.js';
import type { FindInput } from './find-input.js';
import type { FindOptions } from './find-options.js';
import type { FindTreeWalker } from './find-tree-walker.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface RootMatchRequest {
  readonly requested: string;
  readonly rootStats: Stats;
  readonly target: ResolvedTarget;
}

interface WalkedMatchRequest {
  readonly entries: readonly WalkEntry[];
  readonly root: string;
}

interface EntryMatchRequest {
  readonly entry: WalkEntry;
  readonly root: string;
}

const DEFAULT_FOLLOW = false;

/** Scans find roots, evaluates entries in bounded parallel, and applies depths. */
export class ScanFindDirectory implements FindDirectoryScanner {
  private readonly checker: Ro<FindEntryChecker>;

  private readonly defaultFollow: boolean = DEFAULT_FOLLOW;

  private readonly walker: Ro<FindTreeWalker>;

  /** Creates a directory scanner from checker and walker collaborators. */
  public constructor(checker: Ro<FindEntryChecker>, walker: Ro<FindTreeWalker>) {
    this.checker = checker;
    this.walker = walker;
  }

  /** Scans one starting path and returns all matching entries. */
  public async scan(
    ctx: Ro<RunContext>,
    options: FindOptions,
    requested: string,
  ): Promise<FindEntry[]> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    const rootStats: Stats = await this.readRootStats(ctx, options.input, target, requested);
    if (!rootStats.isDirectory() || options.input.maxDepth === ZERO) {
      return await this.rootOnlyMatch(ctx, options, { requested, rootStats, target });
    }
    const entries: readonly WalkEntry[] = await this.walker.walk(ctx, options.input, target.full);
    return await this.walkedMatches(ctx, options, { entries, root: target.full });
  }

  /** Applies depth and predicate checks to one walked entry. */
  private async matchedEntry(
    ctx: Ro<RunContext>,
    options: FindOptions,
    request: EntryMatchRequest,
  ): Promise<FindEntry | undefined> {
    const depth: number = path.relative(request.root, request.entry.path).split(path.sep).length;
    if (typeof options.input.minDepth !== 'undefined' && depth < options.input.minDepth) {
      return NO_VALUE;
    }
    const matched: boolean = await this.checker.matches(
      ctx,
      request.entry.path,
      request.entry.stats,
      options,
    );
    if (!matched) {
      return NO_VALUE;
    }
    return {
      depth,
      full: request.entry.path,
      isRoot: false,
      requested: request.entry.path,
      root: request.root,
      stats: request.entry.stats,
    };
  }

  /** Reads root metadata with stat or lstat according to follow. */
  private async readRootStats(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    target: ResolvedTarget,
    requested: string,
  ): Promise<Stats> {
    return input.follow ?? this.defaultFollow
      ? await ctx.sandbox.stat(target.full, requested)
      : await ctx.sandbox.lstat(target.full, requested);
  }

  /** Evaluates the starting path itself when it is a file or maxDepth is zero. */
  private async rootOnlyMatch(
    ctx: Ro<RunContext>,
    options: FindOptions,
    request: RootMatchRequest,
  ): Promise<FindEntry[]> {
    const matched: boolean = await this.checker.matches(
      ctx,
      request.target.full,
      request.rootStats,
      options,
    );
    if (!matched) {
      return [];
    }
    return [{
      depth: ZERO,
      full: request.target.full,
      isRoot: true,
      requested: request.requested,
      root: request.target.full,
      stats: request.rootStats,
    }];
  }

  /** Evaluates walked entries in bounded parallel and keeps matches. */
  private async walkedMatches(
    ctx: Ro<RunContext>,
    options: FindOptions,
    request: WalkedMatchRequest,
  ): Promise<FindEntry[]> {
    const checked: (FindEntry | undefined)[] = await ctx.tasks.map({
      items: request.entries,
      mapper: async (entry: WalkEntry): Promise<FindEntry | undefined> => await this.matchedEntry(
        ctx,
        options,
        {
          entry,
          root: request.root,
        },
      ),
      signal: ctx.signal,
    });
    const found: FindEntry[] = [];
    for (const entry of checked) {
      if (typeof entry !== 'undefined') {
        found.push(entry);
      }
    }
    return found;
  }
}
