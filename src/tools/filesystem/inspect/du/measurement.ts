import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';

/**
 * Rows and byte total for one du root argument.
 */
export interface Measurement {
  readonly rows: readonly DuEntry[];
  readonly total: number;
}
