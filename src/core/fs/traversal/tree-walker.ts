import type { Ro } from '@/core/readonly/ro.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

/**
 * Lists descendants below a directory with bounded concurrency.
 */
export interface TreeWalker {
  readonly walkAll: (root: string, options?: Ro<WalkOptions>) => Promise<readonly WalkEntry[]>;
}
