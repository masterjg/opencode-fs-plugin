import type { Ro } from '../../support/readonly/ro.js';
import type { WalkEntry } from './walk-entry.js';
import type { WalkOptions } from './walk-options.js';

/** Lists descendants below a directory with bounded concurrency. */
export interface TreeWalker {
  readonly walkAll: (root: string, options?: Ro<WalkOptions>) => Promise<readonly WalkEntry[]>;
}
