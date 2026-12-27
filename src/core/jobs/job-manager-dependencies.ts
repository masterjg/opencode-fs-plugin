import type { BackgroundJobExecutor } from './background-job-executor.js';
import type { CleanupErrorHandler } from './cleanup-error-handler.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import type { JobAdmissionPolicy } from './job-admission-policy.js';
import type { JobCompletionWaiter } from './job-completion-waiter.js';
import type { JobLimits } from './job-limits.js';
import type { JobRetentionPolicy } from './job-retention-policy.js';
import type { JobRunningCounter } from './job-running-counter.js';
import type { JobStore } from './job-store.js';
import type { JobTimer } from './job-timer.js';
import type { Ro } from '../support/readonly/ro.js';
import type { StatusSnapshotter } from './status-snapshotter.js';
import type { WaitResultBuilder } from './wait-result-builder.js';

/** Collaborators required by the persistent job manager. */
export interface JobManagerDependencies {
  readonly admission: Ro<JobAdmissionPolicy>;
  readonly cleaner: Ro<CleanupErrorHandler>;
  readonly counter: Ro<JobRunningCounter>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly executor: Ro<BackgroundJobExecutor>;
  readonly limits: Ro<JobLimits>;
  readonly retention: Ro<JobRetentionPolicy>;
  readonly snapshotter: Ro<StatusSnapshotter>;
  readonly store: Ro<JobStore>;
  readonly timer: Ro<JobTimer>;
  readonly waiter: Ro<JobCompletionWaiter>;
  readonly waitResults: Ro<WaitResultBuilder>;
}
