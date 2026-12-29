import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CompareSortValues } from './compare-sort-values.js';
import type { ParseSortKey } from './parse-sort-key.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Comparator as SortComparator } from './comparator.js';

/** Collaborators required to order and check sort records. */
export interface OrderServices {
  readonly comparator: Ro<SortComparator>;
  readonly keyParser: Ro<ParseSortKey>;
  readonly results: Ro<BufferResultFactory>;
  readonly values: Ro<CompareSortValues>;
}
