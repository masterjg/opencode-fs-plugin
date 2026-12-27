import type { JobLimits } from './job-limits.js';
import type { JobManagerOptions } from './job-manager-options.js';
import type { Ro } from '../support/readonly/ro.js';

/** Resolves configured job admission, retention, and timing limits. */
export interface JobLimitsResolver {
  readonly resolve: (options: Ro<JobManagerOptions>) => JobLimits;
}
