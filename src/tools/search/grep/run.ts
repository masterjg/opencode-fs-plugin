/** Mutable search accumulator carried across rows of one buffer. */
export interface GrepRun {
  readonly count: number;
  readonly lastPrinted: number;
  readonly lines: readonly string[];
  readonly matched: boolean;
}
