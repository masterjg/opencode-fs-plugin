import type { Entry as CpEntry } from '@/tools/filesystem/create/cp/entry.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Outcome of executing one planned cp job.
 */
export interface JobOutcome {
  readonly copied: number;
  readonly job: Ro<CpEntry>;
}
