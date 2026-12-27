import type { CutRange } from './cut-range.js';

/** Parses comma-separated cut field or position lists. */
export interface CutRangeParsing {
  readonly parse: (value: string) => CutRange[];
}
