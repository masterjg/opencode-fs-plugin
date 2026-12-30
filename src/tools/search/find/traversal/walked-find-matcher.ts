import * as path from 'node:path';
import type { CheckFindEntry } from '@/tools/search/find/traversal/check-find-entry.js';
import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { WalkedMatchRequest } from '@/tools/search/find/traversal/walked-match-request.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

interface EntryMatchRequest {
  readonly entry: WalkEntry;
  readonly root: string;
}

/**
 * Evaluates walked find entries in bounded parallel and keeps matches.
 */
export class WalkedFindMatcher {
  private readonly checker: Ro<CheckFindEntry>;

  /**
   * Creates a walked matcher backed by the entry checker.
   *
   * @param checker The checker input.
   */
  public constructor(checker: Ro<CheckFindEntry>) {
    this.checker = checker;
  }

  /**
   * Evaluates walked entries in bounded parallel and keeps matches.
   *
   * @param ctx The ctx input.
   * @param options The options input.
   * @param request The request input.
   * @returns The resulting value.
   */
  public async matches(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    request: Ro<WalkedMatchRequest>,
  ): Promise<FindEntry[]> {
    const checked: (FindEntry | undefined)[] = await ctx.tasks.map({
      items: request.entries,

      /**
       * Handles the mapper operation.
       *
       * @param entry The entry input.
       * @returns The resulting value.
       */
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

  /**
   * Applies depth and predicate checks to one walked entry.
   *
   * @param ctx The ctx input.
   * @param options The options input.
   * @param request The request input.
   * @returns The resulting value.
   */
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
}
