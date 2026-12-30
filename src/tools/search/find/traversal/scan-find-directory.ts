import type { CheckFindEntry } from '@/tools/search/find/traversal/check-find-entry.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import { FindRootEvaluator } from '@/tools/search/find/traversal/find-root-evaluator.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RootMatchRequest } from '@/tools/search/find/traversal/root-match-request.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { WalkedFindMatcher } from '@/tools/search/find/traversal/walked-find-matcher.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkFindTree } from '@/tools/search/find/traversal/walk-find-tree.js';

/**
 * Scans find roots, evaluates entries in bounded parallel, and applies depths.
 */
export class ScanFindDirectory {
  private readonly roots: FindRootEvaluator;

  private readonly walked: WalkedFindMatcher;

  private readonly walker: Ro<WalkFindTree>;

  /**
   * Creates a directory scanner from checker and walker collaborators.
   *
   * @param checker The checker input.
   * @param walker The walker input.
   */
  public constructor(checker: Ro<CheckFindEntry>, walker: Ro<WalkFindTree>) {
    this.roots = new FindRootEvaluator(checker);
    this.walked = new WalkedFindMatcher(checker);
    this.walker = walker;
  }

  /**
   * Scans one starting path and returns all matching entries.
   *
   * @param ctx The ctx input.
   * @param options The options input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async scan(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    requested: string,
  ): Promise<FindEntry[]> {
    const request: RootMatchRequest = await this.roots.prepare(
      ctx,
      options.input,
      requested,
    );
    return await this.collect(
      ctx,
      options,
      request,
    );
  }

  /**
   * Collects root-only or walked matches for one prepared request.
   *
   * @param ctx The ctx input.
   * @param options The options input.
   * @param request The request input.
   * @returns The resulting value.
   */
  private async collect(
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    request: Ro<RootMatchRequest>,
  ): Promise<FindEntry[]> {
    if (!request.rootStats.isDirectory() || options.input.maxDepth === CollectionSizes.empty) {
      return await this.roots.rootOnly(
        ctx,
        request,
        options,
      );
    }
    const rootEntries: FindEntry[] = await this.roots.rootOnly(
      ctx,
      request,
      options,
    );
    const entries: readonly Ro<WalkEntry>[] = await this.walker.walk(
      ctx,
      options.input,
      request.target.full,
    );
    const matches: FindEntry[] = await this.walked.matches(
      ctx,
      options,
      { entries, root: request.target.full },
    );
    return [...rootEntries, ...matches];
  }
}
