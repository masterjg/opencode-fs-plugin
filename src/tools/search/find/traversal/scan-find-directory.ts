import * as path from 'node:path';
import type { CheckFindEntry } from '@/tools/search/find/traversal/check-find-entry.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RootMatchRequest } from '@/tools/search/find/traversal/root-match-request.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';
import type { WalkedMatchRequest } from '@/tools/search/find/traversal/walked-match-request.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkFindTree } from '@/tools/search/find/traversal/walk-find-tree.js';

interface EntryMatchRequest {
  readonly entry: WalkEntry;
  readonly root: string;
}

const DEFAULT_FOLLOW = false;

/** Scans find roots, evaluates entries in bounded parallel, and applies depths. */
export class ScanFindDirectory {
  private readonly checker: Ro<CheckFindEntry>;

  private readonly defaultFollow: boolean = DEFAULT_FOLLOW;

  private readonly walker: Ro<WalkFindTree>;

  /** Creates a directory scanner from checker and walker collaborators. */
  public constructor(checker: Ro<CheckFindEntry>, walker: Ro<WalkFindTree>) {
    this.checker = checker;
    this.walker = walker;
  }

  /** Resolves and authorizes one scan root path. */
  private static async prepareRoot(ctx: Ro<RunContext>, requested: string): Promise<ResolvedTarget> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    return target;
  }

  /** Scans one starting path and returns all matching entries. */
  public async scan(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    requested: string,
  ): Promise<FindEntry[]> {
    const target: ResolvedTarget = await ScanFindDirectory.prepareRoot(ctx, requested);

    const rootStats: Stats = await this.readRootStats(
      ctx,
      options.input,
      target,
      requested,
    );
    return await this.collect(
      ctx,
      options,
      {
        requested,
        rootStats,
        target,
      },
    );
  }

  /** Collects root-only or walked matches for one prepared request. */
  private async collect(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    request: Ro<RootMatchRequest>,
  ): Promise<FindEntry[]> {
    if (!request.rootStats.isDirectory() || options.input.maxDepth === CollectionSizes.empty) {
      return await this.rootOnlyMatch(
        ctx,
        request,
        options,
      );
    }
    const rootEntries: FindEntry[] = await this.rootOnlyMatch(
      ctx,
      request,
      options,
    );

    const entries: readonly Ro<WalkEntry>[] = await this.walker.walk(
      ctx,
      options.input,
      request.target.full,
    );

    const matches: FindEntry[] = await this.walkedMatches(
      ctx,
      options,
      { entries, root: request.target.full },
    );
    return [...rootEntries, ...matches];
  }

  /** Applies depth and predicate checks to one walked entry. */
  private async matchedEntry(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    request: Ro<EntryMatchRequest>,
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
    target: Ro<ResolvedTarget>,
    requested: string,
  ): Promise<Stats> {
    return input.follow ?? this.defaultFollow
      ? await ctx.sandbox.stat(target.full, requested)
      : await ctx.sandbox.lstat(target.full, requested);
  }

  /** Evaluates the starting path itself when it is a file or maxDepth is zero. */
  private async rootOnlyMatch(
    ctx: Ro<RunContext>,
    request: Ro<RootMatchRequest>,
    options: Ro<FindOptions>,
  ): Promise<FindEntry[]> {
    const minDepth: number | undefined = options.input.minDepth;
    if (typeof minDepth !== 'undefined' && minDepth > CollectionSizes.empty) {
      return [];
    }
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
      depth: CollectionSizes.empty,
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
    options: Ro<FindOptions>,
    request: Ro<WalkedMatchRequest>,
  ): Promise<FindEntry[]> {
    const checked: (FindEntry | undefined)[] = await ctx.tasks.map({
      items: request.entries,
      mapper: async (entry: Ro<WalkEntry>): Promise<FindEntry | undefined> => await this.matchedEntry(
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
