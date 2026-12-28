import type { SortKeySpec } from './sort-key-spec.js';

/** Parses GNU sort key expressions into key ranges. */
export interface SortKeyParsing {
  readonly parse: (value: string) => SortKeySpec;
}
