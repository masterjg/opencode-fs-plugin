import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SignedExpression } from './signed-expression.js';
import type { SignedNumberMatching } from './signed-number-matching.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEGATIVE_ONE: number = -ONE;

/** Compares numeric values against GNU `+N`, `-N`, and exact `N` expressions. */
export class SignedNumberMatcher implements SignedNumberMatching {
  private readonly negativeOne: number = NEGATIVE_ONE;

  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  /** Compares an actual value against a parsed sign and expected number. */
  public compare(
    actual: number,
    sign: number,
    expected: number,
  ): boolean {
    if (sign === this.one) {
      return actual > expected;
    }
    if (sign === this.negativeOne) {
      return actual < expected;
    }
    return actual === expected;
  }

  /** Compares an actual value against an expression, optionally flooring it. */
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

  /** Splits an optional leading sign from an expression. */
  public split(expression: string): SignedExpression {
    if (expression.startsWith('+')) {
      return { body: expression.slice(this.one), sign: this.one };
    }
    if (expression.startsWith('-')) {
      return { body: expression.slice(this.one), sign: this.negativeOne };
    }
    return { body: expression, sign: this.zero };
  }
}
