import type { PsRow } from '@/tools/ps/ps-row.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats ps rows into table lines. */
export interface PsTableFormatter {
  readonly format: (rows: readonly Ro<PsRow>[], noHeader: boolean) => string[];
}
