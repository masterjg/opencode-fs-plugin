
const EMPTY_ROWS: readonly string[] = [];

/**
 * Reverses tac output rows without mutating the collected input list.
 */
export class LineReverser {
  private readonly emptyRows: readonly string[] = EMPTY_ROWS;

  /**
   * Handles the reverse operation.
   *
   * @param rows The rows input.
   * @returns The resulting value.
   */
  public reverse(rows: readonly string[]): string[] {
    return [...this.emptyRows, ...rows].reverse();
  }
}
