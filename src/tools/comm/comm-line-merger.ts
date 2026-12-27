import type { CommOptions } from './comm-options.js';
import type { CommRows } from './comm-rows.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Merges sorted comm line rows into column-aligned output. */
export interface CommLineMerger {
  readonly merge: (rows: Ro<CommRows>, options: Ro<CommOptions>) => string[];
}
