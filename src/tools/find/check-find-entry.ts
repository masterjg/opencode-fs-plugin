import type { BitwiseOperations } from '@/core/support/bitwise/bitwise-operations.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { EvalFindExpression } from './eval-find-expression.js';
import type { FindEntryChecker } from './find-entry-checker.js';
import type { FindExpressionEvaluating } from './find-expression-evaluating.js';
import type { FindInput } from './find-input.js';
import type { FindNameMatching } from './find-name-matching.js';
import type { FindOptions } from './find-options.js';
import type { FindSizeMatching } from './find-size-matching.js';
import type { FindTimeMatching } from './find-time-matching.js';
import type { FindTypeMatching } from './find-type-matching.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { MatchFindName } from './match-find-name.js';
import { MatchFindSize } from './match-find-size.js';
import { MatchFindTime } from './match-find-time.js';
import { MatchFindType } from './match-find-type.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SignedNumberMatcher } from './signed-number-matcher.js';
import type { SignedNumberMatching } from './signed-number-matching.js';
import type { Stats } from 'node:fs';

const UNCONSTRAINED = true;

/** Entry predicate inputs passed through the checker pipeline. */
interface MatchCheckRequest {
  readonly ctx: Ro<RunContext>;
  readonly full: string;
  readonly options: Ro<FindOptions>;
  readonly stats: Ro<Stats>;
}

/** Combines find predicates into one entry decision. */
export class CheckFindEntry implements FindEntryChecker {
  private readonly bitwise: Ro<BitwiseOperations> = new IntegerBitwiseOperations();

  private readonly expressions: Ro<FindExpressionEvaluating> = new EvalFindExpression();

  private readonly links: Ro<SignedNumberMatching> = new SignedNumberMatcher();

  private readonly names: Ro<FindNameMatching>;

  private readonly sizes: Ro<FindSizeMatching> = new MatchFindSize();

  private readonly time: Ro<FindTimeMatching>;

  private readonly types: Ro<FindTypeMatching>;

  private readonly unconstrained: boolean = UNCONSTRAINED;

  /** Creates an entry checker backed by the supplied runtime. */
  public constructor(runtime: Ro<Runtime>) {
    this.names = new MatchFindName(runtime);
    this.time = new MatchFindTime((): number => runtime.now());
    this.types = new MatchFindType(runtime);
  }

  /** Reports whether all find predicates accept this entry. */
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

  /** Evaluates empty, symlink-target, and filesystem predicates. */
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

  /** Matches an optional exact inode number. */
  private inumMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    if (typeof input.inum === 'undefined') {
      return this.unconstrained;
    }
    return stats.ino === input.inum;
  }

  /** Matches an optional hard-link count expression. */
  private linksMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.links === 'undefined'
      || this.links.matches(
        stats.nlink,
        input.links,
        false,
      );
  }

  /** Evaluates name, metadata, and content predicates for one entry. */
  private async matchesRequest(request: Ro<MatchCheckRequest>): Promise<boolean> {
    if (!this.names.matches(request.full, request.options.patterns)) {
      return false;
    }
    if (!this.metadataMatches(request.stats, request.options)) {
      return false;
    }
    return await this.contentMatches(request);
  }

  /** Matches scalar, age, reference, and owner predicates. */
  private metadataMatches(stats: Ro<Stats>, options: Ro<FindOptions>): boolean {
    if (!this.scalarMatches(stats, options.input)) {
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

  /** Matches optional octal permission bits. */
  private permMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.perm === 'undefined'
      || this.bitwise.and(stats.mode, OCTAL_7777) === Number.parseInt(input.perm, EIGHT);
  }

  /** Matches all scalar metadata predicates. */
  private scalarMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return this.typeMatches(stats, input)
      && this.sizeMatches(stats, input)
      && this.permMatches(stats, input)
      && this.linksMatches(stats, input)
      && this.inumMatches(stats, input);
  }

  /** Matches optional size expression. */
  private sizeMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.size === 'undefined' || this.sizes.matches(stats, input.size);
  }

  /** Matches optional entry type. */
  private typeMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.type === 'undefined' || this.types.matches(stats, input.type);
  }
}
