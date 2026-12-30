/**
 * Aggregate outcome of one sequential path-removal pass.
 */
export interface RemovalOutcome {
  readonly removed: readonly string[];
  readonly warnings: readonly string[];
}
