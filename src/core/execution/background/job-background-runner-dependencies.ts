import type { JobManager } from '../../jobs/job-manager.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the job-backed background runner. */
export interface JobBackgroundRunnerDependencies {
  readonly jobs: Ro<JobManager>;
}
