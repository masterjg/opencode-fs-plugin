import type { FindmntInput } from '@/tools/findmnt/findmnt-input.js';
import type { FindmntRow } from '@/tools/findmnt/findmnt-row.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Filters findmnt rows by filesystem type and path prefixes. */
export interface FindmntRowFilter {
  readonly filter: (rows: readonly Ro<FindmntRow>[], input: Ro<FindmntInput>) => FindmntRow[];
}
