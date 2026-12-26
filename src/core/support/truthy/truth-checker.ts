/** Evaluates JavaScript-style truthiness for unknown values. */
export interface TruthChecker {
  readonly check: (value: unknown) => boolean;
}
