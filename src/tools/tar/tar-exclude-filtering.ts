import type { Ro } from '@/core/support/readonly/ro.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Decides whether a walked entry should be included in a tar source collection. */
export interface TarExcludeFiltering {
  readonly include: (entry: Ro<WalkEntry>, member: string) => boolean;
}
