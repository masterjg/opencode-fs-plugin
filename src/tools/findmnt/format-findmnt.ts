import type { FindmntFormatter } from '@/tools/findmnt/findmnt-formatter.js';
import type { FindmntRow } from '@/tools/findmnt/findmnt-row.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const HEADER = 'TARGET SOURCE FSTYPE OPTIONS';

/** Formats mount entries as findmnt display rows. */
export class FindmntTableFormatter implements FindmntFormatter {
  /** Formats one mount entry as a findmnt row. */
  public format(row: Ro<FindmntRow>): string {
    return `${row.target} ${row.source} ${row.fsType} ${row.options}`;
  }

  /** Returns the findmnt header line. */
  public header(): string {
    return HEADER;
  }
}
