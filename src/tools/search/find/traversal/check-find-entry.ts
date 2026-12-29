import { EvalFindExpression } from '@/tools/search/find/expressions/eval-find-expression.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Options as FindOptions } from '@/tools/search/find/options.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { FindName as MatchFindName } from '@/tools/search/find/match/find-name.js';
import { FindSize as MatchFindSize } from '@/tools/search/find/match/find-size.js';
import { FindTime as MatchFindTime } from '@/tools/search/find/match/find-time.js';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SignedNumberMatcher } from '@/tools/search/find/expressions/signed-number-matcher.js';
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
export class CheckFindEntry {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly expressions: EvalFindExpression = new EvalFindExpression();

  private readonly links: SignedNumberMatcher = new SignedNumberMatcher();

  private readonly names: MatchFindName;

  private readonly sizes: MatchFindSize = new MatchFindSize();

  private readonly time: MatchFindTime;

  private readonly types: MatchFindType;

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
      || this.bitwise.and(
        stats.mode,
        FileModeMasks.fullPermissions,
      ) === Number.parseInt(input.perm, NumberRadices.octal);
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
