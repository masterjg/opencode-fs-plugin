import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { FindSize as MatchFindSize } from '@/tools/search/find/match/find-size.js';
import type { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SignedNumberMatcher } from '@/tools/search/find/expressions/signed-number-matcher.js';
import type { Stats } from 'node:fs';

const UNCONSTRAINED = true;

/**
 * Matches scalar find metadata predicates for one entry.
 */
export class FindScalarMatcher {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly links: SignedNumberMatcher = new SignedNumberMatcher();

  private readonly sizes: MatchFindSize = new MatchFindSize();

  private readonly types: Ro<MatchFindType>;

  private readonly unconstrained: boolean = UNCONSTRAINED;

  /**
   * Creates a scalar matcher sharing the entry type matcher.
   *
   * @param types The types input.
   */
  public constructor(types: Ro<MatchFindType>) {
    this.types = types;
  }

  /**
   * Matches all scalar metadata predicates.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public matches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return this.typeMatches(stats, input)
      && this.sizeMatches(stats, input)
      && this.permMatches(stats, input)
      && this.linksMatches(stats, input)
      && this.inumMatches(stats, input);
  }

  /**
   * Matches an optional exact inode number.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private inumMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    if (typeof input.inum === 'undefined') {
      return this.unconstrained;
    }
    return stats.ino === input.inum;
  }

  /**
   * Matches an optional hard-link count expression.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private linksMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.links === 'undefined'
      || this.links.matches(
        stats.nlink,
        input.links,
        false,
      );
  }

  /**
   * Matches optional octal permission bits.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private permMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.perm === 'undefined'
      || this.bitwise.and(
        stats.mode,
        FileModeMasks.fullPermissions,
      ) === Number.parseInt(input.perm, NumberRadices.octal);
  }

  /**
   * Matches optional size expression.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private sizeMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.size === 'undefined' || this.sizes.matches(stats, input.size);
  }

  /**
   * Matches optional entry type.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private typeMatches(stats: Ro<Stats>, input: Ro<FindInput>): boolean {
    return typeof input.type === 'undefined' || this.types.matches(stats, input.type);
  }
}
