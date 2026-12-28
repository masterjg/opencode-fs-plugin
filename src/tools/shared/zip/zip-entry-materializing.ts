import type { PlannedZipEntry } from './planned-zip-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipContents } from './zip-contents.js';

/** Materializes one planned ZIP archive entry. */
export interface ZipEntryMaterializing {
  readonly materialize: (
    ctx: Ro<RunContext>,
    zip: Ro<ZipContents>,
    item: Ro<PlannedZipEntry>,
  ) => Promise<void>;
}
