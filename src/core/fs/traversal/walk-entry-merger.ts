import type { Ro } from '../../support/readonly/ro.js';
import type { WalkEntry } from './walk-entry.js';

/** Merges resolved directory entries with recursively collected subtrees. */
export interface WalkEntryMerger {
  readonly merge: (
    resolved: Ro<readonly (WalkEntry | undefined)[]>,
    subtrees: Ro<readonly (WalkEntry[] | undefined)[]>,
  ) => WalkEntry[];
}
