import type { TrashPaths } from './paths.js';

/** Prepared trash layout and the paths accepted into it. */
export interface TrashBatch {
  readonly directories: TrashPaths;
  readonly trashed: readonly string[];
}
