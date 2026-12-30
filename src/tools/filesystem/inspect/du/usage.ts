import type { Entry as DuEntry } from '@/tools/filesystem/inspect/du/entry.js';

/**
 * Local du rows and byte total measured below one root.
 */
export interface Usage {
  readonly local: readonly DuEntry[];
  readonly total: number;
}
