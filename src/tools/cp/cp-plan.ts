import type { CpDestination } from './cp-destination.js';
import type { CpEntry } from './cp-entry.js';
import type { CpSource } from './cp-source.js';

/** Complete cp plan with resolved sources, destination, and jobs. */
export interface CpPlan {
  readonly destination: CpDestination;
  readonly jobs: readonly CpEntry[];
  readonly sources: readonly CpSource[];
}
