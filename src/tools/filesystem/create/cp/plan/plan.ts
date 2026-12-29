import type { Destination as CpDestination } from '../destination.js';
import type { Entry as CpEntry } from '../entry.js';
import type { Source as CpSource } from '../source.js';

/** Complete cp plan with resolved sources, destination, and jobs. */
export interface Plan {
  readonly destination: CpDestination;
  readonly jobs: readonly CpEntry[];
  readonly sources: readonly CpSource[];
}
