import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';

/** Compares sort values using text, numeric, human, and version modes. */
export interface SortValueComparing {
  readonly compare: (
    left: string,
    right: string,
    input: Ro<SortInput>,
    spec?: Ro<SortKeySpec>,
  ) => number;
  readonly versionCompare: (left: string, right: string) => number;
}
