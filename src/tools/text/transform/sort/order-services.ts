import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CompareSortValues } from '@/tools/text/transform/sort/values/compare-sort-values.js';
import type { ParseSortKey } from '@/tools/text/transform/sort/parse-sort-key.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';

/**
 * Collaborators required to order and check sort records.
 */
export interface OrderServices {
  readonly comparator: Ro<SortComparator>;
  readonly keyParser: Ro<ParseSortKey>;
  readonly results: Ro<BufferResultFactory>;
  readonly values: Ro<CompareSortValues>;
}
