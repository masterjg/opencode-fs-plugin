import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './input.js';
import type { SortKeySpec } from './key-spec.js';

/** Function signature for row-oriented sort operations. */
export type SortRowsFunction<TResult> = (
  rows: Ro<string[]>,
  input: Ro<SortInput>,
  keys: Ro<SortKeySpec[]> | undefined,
) => TResult;
