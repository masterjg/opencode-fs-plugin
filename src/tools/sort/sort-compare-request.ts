import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';

/** Values needed to compare two sort rows. */
export interface SortCompareRequest {
  readonly input: Ro<SortInput>;
  readonly keys: Ro<SortKeySpec[]> | undefined;
  readonly left: string;
  readonly right: string;
}
