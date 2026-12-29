import type { Ro } from '@/core/support/readonly/ro.js';
import type { Input as SortInput } from './input.js';
import type { KeySpec as SortKeySpec } from './key-spec.js';

/** Function signature for row-oriented sort operations. */
export type RowsFunction<TResult> = (
  rows: Ro<string[]>,
  input: Ro<SortInput>,
  keys: Ro<SortKeySpec[]> | undefined,
) => TResult;
