import type { Entry as CpEntry } from './entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Outcome of executing one planned cp job. */
export interface JobOutcome {
  readonly copied: number;
  readonly job: Ro<CpEntry>;
}
