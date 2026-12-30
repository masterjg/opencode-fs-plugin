/**
 * Input accepting either one expression or an expression list.
 */
export interface ExpressionsInput {
  readonly expression?: string;
  readonly expressions?: readonly string[];
}
