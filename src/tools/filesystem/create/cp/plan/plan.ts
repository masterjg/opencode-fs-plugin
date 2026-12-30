import type { Destination as CpDestination } from '@/tools/filesystem/create/cp/destination.js';
import type { Entry as CpEntry } from '@/tools/filesystem/create/cp/entry.js';
import type { Source as CpSource } from '@/tools/filesystem/create/cp/source.js';

/**
 * Complete cp plan with resolved sources, destination, and jobs.
 */
export interface Plan {
  readonly destination: CpDestination;
  readonly jobs: readonly CpEntry[];
  readonly sources: readonly CpSource[];
}
