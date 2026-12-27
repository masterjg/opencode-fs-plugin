/** Reverses the row order of collected tac input lines. */
export interface TacLineReversal {
  readonly reverse: (rows: readonly string[]) => string[];
}
