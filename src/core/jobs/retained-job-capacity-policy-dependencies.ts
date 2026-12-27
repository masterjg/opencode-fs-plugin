import type { CleanupErrorHandler } from './cleanup-error-handler.js';
import type { JobStore } from './job-store.js';
import type { JobTimer } from './job-timer.js';
import type { Ro } from '../support/readonly/ro.js';

/** Collaborators required by the retained job capacity policy. */
export interface RetainedJobCapacityPolicyDependencies {
  readonly cleaner: Ro<CleanupErrorHandler>;
  readonly store: Ro<JobStore>;
  readonly timer: Ro<JobTimer>;
}
