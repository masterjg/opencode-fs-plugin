/**
 * Deepest existing ancestor path and the missing tail below it.
 */
export interface ExistingAncestor {
  readonly real: string;
  readonly tail: readonly string[];
}
