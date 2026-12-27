import type { JobStatus } from './job-status.js';
import type { Ro } from '../support/readonly/ro.js';

/** Persists background job status snapshots to disk. */
export interface JobStore {
  readonly directory: string;
  readonly remove: (statusPath: string) => Promise<void>;
  readonly write: (
    status: Ro<JobStatus> & { readonly hasResult?: boolean },
  ) => Promise<void>;
}
