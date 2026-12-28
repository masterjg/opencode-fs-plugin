import type { DiffEntry } from './diff-entry.js';
import type { DiffInput } from './diff-input.js';
import type { DiffPair } from './diff-pair.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Recursively collects diff entries for a directory pair. */
export interface DirectoryTreeCollector {
  readonly collect: (
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    pair: Ro<DiffPair>,
  ) => Promise<DiffEntry[]>;
}
