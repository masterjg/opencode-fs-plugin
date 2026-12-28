import type { CpEntry } from './cp-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Outcome of executing one planned cp job. */
export interface CpJobOutcome {
  readonly copied: number;
  readonly job: Ro<CpEntry>;
}
