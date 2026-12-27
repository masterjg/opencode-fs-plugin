import type { DuEntry } from '@/tools/du/du-entry.js';

/** Rows and byte total for one du root argument. */
export interface DuMeasurement {
  readonly rows: readonly DuEntry[];
  readonly total: number;
}
