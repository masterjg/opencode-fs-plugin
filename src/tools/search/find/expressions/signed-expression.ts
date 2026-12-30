/**
 * Split numeric expression body and its comparison sign.
 */
export interface SignedExpression {
  readonly body: string;
  readonly sign: number;
}
