import type { Ro } from '@/core/readonly/ro.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

/**
 * Values needed to compare two sort rows.
 */
export interface CompareRequest {
  readonly input: Ro<SortInput>;
  readonly keys: Ro<SortKeySpec[]> | undefined;
  readonly left: string;
  readonly right: string;
}
