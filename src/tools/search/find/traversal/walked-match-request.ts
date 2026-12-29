import type { Ro } from '@/core/support/readonly/ro.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Walked entries and root path passed to parallel matching. */
export interface WalkedMatchRequest {
  readonly entries: readonly Ro<WalkEntry>[];
  readonly root: string;
}
