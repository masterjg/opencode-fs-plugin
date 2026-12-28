import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';

/** Applies sort reverse, whole-line, and key extraction operations. */
export interface SortComparing {
  readonly applyReverse: (result: number, input: Ro<SortInput>) => number;
  readonly compareWholeLine: (
    left: string,
    right: string,
    input: Ro<SortInput>,
  ) => number;
  readonly key: (value: string, input: Ro<SortInput>) => string;
  readonly keyText: (
    value: string,
    spec: Ro<SortKeySpec>,
    input: Ro<SortInput>,
  ) => string;
}
