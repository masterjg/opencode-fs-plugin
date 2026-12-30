import type { Ro } from '@/core/readonly/ro.js';
import type { Input as SortInput } from '@/tools/text/transform/sort/input.js';
import type { KeySpec as SortKeySpec } from '@/tools/text/transform/sort/key-spec.js';

/**
 * Function signature for row-oriented sort operations.
 */
export type RowsFunction<TResult> = (
  rows: Ro<string[]>,
  input: Ro<SortInput>,
  keys: Ro<SortKeySpec[]> | undefined,
) => TResult;
