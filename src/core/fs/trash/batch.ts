import type { Paths as TrashPaths } from '@/core/fs/trash/paths.js';

/**
 * Prepared trash layout and the paths accepted into it.
 */
export interface Batch {
  readonly directories: TrashPaths;
  readonly trashed: readonly string[];
}
