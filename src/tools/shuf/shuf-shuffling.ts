import type { ShufDelimiter } from './shuf-delimiter.js';

/** Splits and shuffles shuf input records. */
export interface ShufShuffling {
  readonly shuffle: (
    text: string,
    delimiter: ShufDelimiter,
    headCount?: number,
  ) => string[];
}
