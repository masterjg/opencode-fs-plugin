import type { Ro } from '@/core/support/readonly/ro.js';
import type { Input as SortInput } from './input.js';
import type { KeySpec as SortKeySpec } from './key-spec.js';

/** Values needed to compare two sort rows. */
export interface CompareRequest {
  readonly input: Ro<SortInput>;
  readonly keys: Ro<SortKeySpec[]> | undefined;
  readonly left: string;
  readonly right: string;
}
