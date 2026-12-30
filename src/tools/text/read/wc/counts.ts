/**
 * Counts computed for one wc input unit.
 */
export interface Counts {
  readonly bytes: number;
  readonly chars: number;
  readonly lines: number;
  readonly maxLine: number;
  readonly words: number;
}
