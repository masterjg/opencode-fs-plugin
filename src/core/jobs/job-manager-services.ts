import type { AtomicJobStore } from './atomic-job-store.js';
import type { BoundedBackgroundJobExecutor } from './bounded-background-job-executor.js';
import type { CleanupErrorTolerator } from './cleanup-error-tolerator.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import type { JobLimits } from './job-limits.js';
import type { JobRecordSnapshotter } from './job-record-snapshotter.js';
import type { JobWaitResultBuilder } from './job-wait-result-builder.js';
import type { LimitJobAdmissionPolicy } from './limit-job-admission-policy.js';
import type { RetainedJobCapacityPolicy } from './retained-job-capacity-policy.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RunningJobCounter } from './running-job-counter.js';
import type { RuntimeJobCompletionWaiter } from './runtime-job-completion-waiter.js';
import type { RuntimeJobTimer } from './runtime-job-timer.js';

interface JobManagerDependencies {
  readonly admission: Ro<LimitJobAdmissionPolicy>;
  readonly cleaner: Ro<CleanupErrorTolerator>;
  readonly counter: Ro<RunningJobCounter>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly executor: Ro<BoundedBackgroundJobExecutor>;
  readonly limits: Ro<JobLimits>;
  readonly retention: Ro<RetainedJobCapacityPolicy>;
  readonly snapshotter: Ro<JobRecordSnapshotter>;
  readonly store: Ro<AtomicJobStore>;
  readonly timer: Ro<RuntimeJobTimer>;
  readonly waiter: Ro<RuntimeJobCompletionWaiter>;
  readonly waitResults: Ro<JobWaitResultBuilder>;
}

/** Collaborators required by the persistent job manager. */
export class JobManagerServices {
  public readonly admission: Ro<LimitJobAdmissionPolicy>;

  public readonly cleaner: Ro<CleanupErrorTolerator>;

  public readonly counter: Ro<RunningJobCounter>;

  public readonly errors: Ro<ErrorNormalizer>;

  public readonly executor: Ro<BoundedBackgroundJobExecutor>;

  public readonly limits: Ro<JobLimits>;

  public readonly retention: Ro<RetainedJobCapacityPolicy>;

  public readonly snapshotter: Ro<JobRecordSnapshotter>;

  public readonly store: Ro<AtomicJobStore>;

  public readonly timer: Ro<RuntimeJobTimer>;

  public readonly waiter: Ro<RuntimeJobCompletionWaiter>;

  public readonly waitResults: Ro<JobWaitResultBuilder>;

  public constructor(dependencies: JobManagerDependencies) {
    this.admission = dependencies.admission;
    this.cleaner = dependencies.cleaner;
    this.counter = dependencies.counter;
    this.errors = dependencies.errors;
    this.executor = dependencies.executor;
    this.limits = dependencies.limits;
    this.retention = dependencies.retention;
    this.snapshotter = dependencies.snapshotter;
    this.store = dependencies.store;
    this.timer = dependencies.timer;
    this.waiter = dependencies.waiter;
    this.waitResults = dependencies.waitResults;
  }
}
