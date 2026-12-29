import type { CpDestination } from '../destination.js';
import type { CpEntry } from '../entry.js';
import type { CpSource } from '../source.js';

/** Complete cp plan with resolved sources, destination, and jobs. */
export interface CpPlan {
  readonly destination: CpDestination;
  readonly jobs: readonly CpEntry[];
  readonly sources: readonly CpSource[];
}
