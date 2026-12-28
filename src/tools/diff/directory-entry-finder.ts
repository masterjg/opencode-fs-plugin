import type { DiffEntry } from './diff-entry.js';
import type { DiffInput } from './diff-input.js';
import type { DiffPair } from './diff-pair.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Finds diff directory names, missing entries, and file contents. */
export interface DirectoryEntryFinder {
  readonly collectNames: (
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    dirs: readonly string[],
  ) => Promise<Set<string>>;
  readonly missingItem: (
    pair: Ro<DiffPair>,
    name: string,
    leftExists: boolean,
  ) => DiffEntry;
  readonly readFile: (ctx: Ro<RunContext>, file: string) => Promise<Buffer>;
}
