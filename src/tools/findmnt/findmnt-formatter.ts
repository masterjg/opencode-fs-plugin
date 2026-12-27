import type { FindmntRow } from '@/tools/findmnt/findmnt-row.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats findmnt header and mount rows. */
export interface FindmntFormatter {
  readonly format: (row: Ro<FindmntRow>) => string;
  readonly header: () => string;
}
