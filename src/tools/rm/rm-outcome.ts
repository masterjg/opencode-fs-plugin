/** Result of removing one rm path. */
export interface RmOutcome {
  readonly removed: readonly string[];
  readonly warnings: readonly string[];
}
