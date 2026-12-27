/** Result of removing one rmdir path or parent chain. */
export interface RmdirOutcome {
  readonly removed: readonly string[];
  readonly warnings: readonly string[];
}
