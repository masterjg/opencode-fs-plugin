import type { TacLineReversal } from './tac-line-reversal.js';

const EMPTY_ROWS: readonly string[] = [];

/** Reverses tac output rows without mutating the collected input list. */
export class TacLineReverser implements TacLineReversal {
  private readonly emptyRows: readonly string[] = EMPTY_ROWS;

  public reverse(rows: readonly string[]): string[] {
    return [...this.emptyRows, ...rows].reverse();
  }
}
