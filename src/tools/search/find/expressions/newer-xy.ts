import type { FindTimeLetter } from './time-letter.js';

/** Parsed GNU `-newerXY` reference and time-field selection. */
export interface FindNewerXY {
  readonly value: number;
  readonly xLetter: FindTimeLetter;
  readonly yLetter: FindTimeLetter;
}
