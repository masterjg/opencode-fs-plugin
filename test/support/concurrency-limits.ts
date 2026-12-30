const SEQUENTIAL = 1;

const PAIR = 2;

/**
 * Concurrency limits used by traversal and copy test fixtures.
 */
export class ConcurrencyLimits {
  /**
   * Limit running two tasks in parallel.
   */
  public static readonly pair = PAIR;

  /**
   * Limit running one task at a time.
   */
  public static readonly sequential = SEQUENTIAL;
}
