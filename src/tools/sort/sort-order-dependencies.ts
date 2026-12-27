import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { SortComparing } from './sort-comparing.js';
import type { SortKeyParsing } from './sort-key-parsing.js';
import type { SortValueComparing } from './sort-value-comparing.js';

/** Collaborators required to order and check sort records. */
export interface SortOrderDependencies {
  readonly comparator: SortComparing;
  readonly keyParser: SortKeyParsing;
  readonly results: ResultFactory;
  readonly values: SortValueComparing;
}
