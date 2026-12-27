import type { MaterializedEntry } from './materialized-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Writes one planned archive entry to the filesystem. */
export interface ArchiveEntryMaterializing {
  readonly materialize: (
    ctx: Ro<RunContext>,
    entry: Ro<MaterializedEntry>,
  ) => Promise<void>;
}
