import { EvalFindExpression } from '@/tools/search/find/expressions/eval-find-expression.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import { FindScalarMatcher } from '@/tools/search/find/traversal/find-scalar-matcher.js';
import { FindName as MatchFindName } from '@/tools/search/find/match/find-name.js';
import { FindTime as MatchFindTime } from '@/tools/search/find/match/find-time.js';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';

/**
 * Entry predicate inputs passed through the checker pipeline.
 */
interface MatchCheckRequest {
  readonly ctx: Ro<RunContext>;
  readonly full: string;
  readonly options: Ro<FindOptions>;
  readonly stats: Ro<Stats>;
}

/**
 * Combines find predicates into one entry decision.
 */
export class CheckFindEntry {
  private readonly expressions: EvalFindExpression = new EvalFindExpression();

  private readonly names: MatchFindName;

  private readonly scalars: FindScalarMatcher;

  private readonly time: MatchFindTime;

  private readonly types: MatchFindType;

  /**
   * Creates an entry checker backed by the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.names = new MatchFindName(runtime);
    this.time = new MatchFindTime((): number => runtime.now());
    this.types = new MatchFindType(runtime);
    this.scalars = new FindScalarMatcher(this.types);
  }

  /**
   * Reports whether all find predicates accept this entry.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param stats The stats input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async matches(
    ctx: Ro<RunContext>,
    full: string,
    stats: Ro<Stats>,
    options: Ro<FindOptions>,
  ): Promise<boolean> {
    return await this.matchesRequest({
      ctx,
      full,
      options,
      stats,
    });
  }

  /**
   * Evaluates empty, symlink-target, and filesystem predicates.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  private async contentMatches(request: Ro<MatchCheckRequest>): Promise<boolean> {
    if ((request.options.input.empty ?? false) && !await this.expressions.isEmpty(
      request.ctx.sandbox,
      request.full,
      request.stats,
    )) {
      return false;
    }
    if (!await this.names.targetMatches(
      request.full,
      request.stats,
      request.options.patterns,
    )) {
      return false;
    }
    return await this.types.matchesFilesystem(
      request.full,
      request.stats,
      request.options.patterns,
    );
  }

  /**
   * Evaluates name, metadata, and content predicates for one entry.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  private async matchesRequest(request: Ro<MatchCheckRequest>): Promise<boolean> {
    if (!this.names.matches(request.full, request.options.patterns)) {
      return false;
    }
    if (!this.metadataMatches(request.stats, request.options)) {
      return false;
    }
    return await this.contentMatches(request);
  }

  /**
   * Matches scalar, age, reference, and owner predicates.
   *
   * @param stats The stats input.
   * @param options The options input.
   * @returns The resulting value.
   */
  private metadataMatches(stats: Ro<Stats>, options: Ro<FindOptions>): boolean {
    if (!this.scalars.matches(stats, options.input)) {
      return false;
    }
    if (!this.time.matchesAge(stats, options.input)) {
      return false;
    }
    if (!this.time.newerMatches(stats, options.patterns)) {
      return false;
    }
    return this.expressions.ownerMatches(stats, options.patterns);
  }
}
