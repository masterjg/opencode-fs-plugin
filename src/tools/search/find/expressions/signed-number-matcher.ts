import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { SignedExpression } from '@/tools/search/find/expressions/signed-expression.js';

const EXACT_SIGN = 0;

const NEGATIVE_SIGN = -1;

const POSITIVE_SIGN = 1;

/**
 * Compares numeric values against GNU `+N`, `-N`, and exact `N` expressions.
 */
export class SignedNumberMatcher {
  private readonly exactSign: number = EXACT_SIGN;

  private readonly negativeSign: number = NEGATIVE_SIGN;

  private readonly positiveSign: number = POSITIVE_SIGN;

  /**
   * Compares an actual value against a parsed sign and expected number.
   *
   * @param actual The actual input.
   * @param sign The sign input.
   * @param expected The expected input.
   * @returns The resulting value.
   */
  public compare(
    actual: number,
    sign: number,
    expected: number,
  ): boolean {
    if (sign === this.positiveSign) {
      return actual > expected;
    }
    if (sign === this.negativeSign) {
      return actual < expected;
    }
    return actual === expected;
  }

  /**
   * Compares an actual value against an expression, optionally flooring it.
   *
   * @param actual The actual input.
   * @param expression The expression input.
   * @param whole The whole input.
   * @returns The resulting value.
   */
  public matches(
    actual: number,
    expression: string,
    whole: boolean,
  ): boolean {
    const value: number = whole ? Math.floor(actual) : actual;
    const parsed: Ro<SignedExpression> = this.split(expression);
    return this.compare(
      value,
      parsed.sign,
      Number(parsed.body),
    );
  }

  /**
   * Splits an optional leading sign from an expression.
   *
   * @param expression The expression input.
   * @returns The resulting value.
   */
  public split(expression: string): SignedExpression {
    if (expression.startsWith('+')) {
      return { body: expression.slice(SequenceIndexes.next), sign: this.positiveSign };
    }
    if (expression.startsWith('-')) {
      return { body: expression.slice(SequenceIndexes.next), sign: this.negativeSign };
    }
    return { body: expression, sign: this.exactSign };
  }
}
