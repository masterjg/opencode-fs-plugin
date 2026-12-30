import type { TimeLetter as FindTimeLetter } from '@/tools/search/find/expressions/time-letter.js';

/**
 * Parsed GNU `-newerXY` reference and time-field selection.
 */
export interface NewerXy {
  readonly value: number;
  readonly xLetter: FindTimeLetter;
  readonly yLetter: FindTimeLetter;
}
