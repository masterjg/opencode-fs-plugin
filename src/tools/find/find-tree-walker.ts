import type { FindInput } from './find-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Walks below one find root with bounded concurrency. */
export interface FindTreeWalker {
  readonly walk: (
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    root: string,
  ) => Promise<readonly WalkEntry[]>;
}
