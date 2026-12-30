import type { CheckFindEntry } from '@/tools/search/find/traversal/check-find-entry.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RootMatchRequest } from '@/tools/search/find/traversal/root-match-request.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

const DEFAULT_FOLLOW = false;

/**
 * Prepares find roots and evaluates the starting path itself.
 */
export class FindRootEvaluator {
  private readonly checker: Ro<CheckFindEntry>;

  private readonly defaultFollow: boolean = DEFAULT_FOLLOW;

  /**
   * Creates a root evaluator backed by the entry checker.
   *
   * @param checker The checker input.
   */
  public constructor(checker: Ro<CheckFindEntry>) {
    this.checker = checker;
  }

  /**
   * Resolves, authorizes, and stats one scan root path.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async prepare(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    requested: string,
  ): Promise<RootMatchRequest> {
    const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    const rootStats: Stats = await this.readRootStats(
      ctx,
      input,
      target,
      requested,
    );
    return {
      requested,
      rootStats,
      target,
    };
  }

  /**
   * Evaluates the starting path itself when it is a file or maxDepth is zero.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async rootOnly(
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

  /**
   * Reads root metadata with stat or lstat according to follow.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param target The target input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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
}
