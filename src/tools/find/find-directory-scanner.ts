import type { FindEntry } from './find-entry.js';
import type { FindOptions } from './find-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Scans one starting find path and returns matching entries. */
export interface FindDirectoryScanner {
  readonly scan: (
    ctx: Ro<RunContext>,
    options: Ro<FindOptions>,
    requested: string,
  ) => Promise<FindEntry[]>;
}
