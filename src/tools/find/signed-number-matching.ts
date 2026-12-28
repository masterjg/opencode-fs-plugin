import type { SignedExpression } from './signed-expression.js';

/** Evaluates signed numeric find expressions. */
export interface SignedNumberMatching {
  readonly compare: (
    actual: number,
    sign: number,
    expected: number,
  ) => boolean;
  readonly matches: (
    actual: number,
    expression: string,
    whole: boolean,
  ) => boolean;
  readonly split: (expression: string) => SignedExpression;
}
