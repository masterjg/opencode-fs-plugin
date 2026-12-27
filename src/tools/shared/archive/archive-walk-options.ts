import type { Ro } from '@/core/support/readonly/ro.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Options for walking directory members into an archive. */
export interface ArchiveWalkOptions {
  readonly concurrency: number;
  readonly include?: ((entry: Ro<WalkEntry>, member: string) => boolean) | undefined;
  readonly signal: Ro<AbortSignal>;
}
