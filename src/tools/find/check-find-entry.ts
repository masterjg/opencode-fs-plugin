import type { BitwiseOperations } from '@/core/support/bitwise/bitwise-operations.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { EvalFindExpression } from './eval-find-expression.js';
import type { FindEntryChecker } from './find-entry-checker.js';
import type { FindInput } from './find-input.js';
import type { FindOptions } from './find-options.js';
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
import type { Stats } from 'node:fs';

const UNCONSTRAINED = true;

/** Combines find predicates into one entry decision. */
export class CheckFindEntry implements FindEntryChecker {
  private readonly bitwise: Ro<BitwiseOperations> = new IntegerBitwiseOperations();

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
    this.time = new MatchFindTime(() => runtime.now());
    this.types = new MatchFindType(runtime);
  }

  /** Reports whether all find predicates accept this entry. */
  public async matches(
    ctx: Ro<RunContext>,
    full: string,
    stats: Ro<Stats>,
    options: FindOptions,
  ): Promise<boolean> {
    if (!this.names.matches(full, options.patterns)) {
      return false;
    }
    if (!this.metadataMatches(stats, options)) {
      return false;
    }
    return await this.contentMatches(ctx, full, stats, options);
  }

  /** Evaluates empty, symlink-target, and filesystem predicates. */
  private async contentMatches(
    ctx: Ro<RunContext>,
    full: string,
    stats: Ro<Stats>,
    options: FindOptions,
  ): Promise<boolean> {
    if ((options.input.empty ?? false) && !await this.expressions.isEmpty(ctx.sandbox, full, stats)) {
      return false;
    }
    if (!await this.names.targetMatches(full, stats, options.patterns)) {
      return false;
    }
    return await this.types.matchesFilesystem(full, stats, options.patterns);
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
      || this.links.matches(stats.nlink, input.links, false);
  }

  /** Matches scalar, age, reference, and owner predicates. */
  private metadataMatches(stats: Ro<Stats>, options: FindOptions): boolean {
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
