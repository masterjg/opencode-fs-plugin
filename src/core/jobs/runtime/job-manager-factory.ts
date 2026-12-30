import { AtomicJobStore } from '@/core/jobs/persistence/atomic-job-store.js';
import type { Factory as BaseJobManagerFactory } from '@/core/jobs/manager/factory.js';
import { BoundedBackgroundJobExecutor } from '@/core/jobs/capacity/bounded-background-job-executor.js';
import { BoundedJobResultBounder } from '@/core/jobs/capacity/bounded-job-result-bounder.js';
import { ByteSafeUtf8Truncator } from '@/core/jobs/waiting/byte-safe-utf8-truncator.js';
import { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import { ConfiguredJobLimitsResolver } from '@/core/jobs/capacity/configured-job-limits-resolver.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Limits as JobLimits } from '@/core/jobs/capacity/limits.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Options as JobManagerOptions } from '@/core/jobs/manager/options.js';
import { Services as JobManagerServices } from '@/core/jobs/manager/services.js';
import { RecordSnapshotter as JobRecordSnapshotter } from '@/core/jobs/persistence/record-snapshotter.js';
import { WaitResultBuilder as JobWaitResultBuilder } from '@/core/jobs/waiting/wait-result-builder.js';
import { LimitJobAdmissionPolicy } from '@/core/jobs/capacity/limit-job-admission-policy.js';
import { PersistentJobManager } from '@/core/jobs/persistence/persistent-job-manager.js';
import { RetainedJobCapacityPolicy } from '@/core/jobs/capacity/retained-job-capacity-policy.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RunningJobCounter } from '@/core/jobs/capacity/running-job-counter.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { JobCompletionWaiter as RuntimeJobCompletionWaiter } from '@/core/jobs/runtime/job-completion-waiter.js';
import { JobDirectoryResolver as RuntimeJobDirectoryResolver } from '@/core/jobs/runtime/job-directory-resolver.js';
import { JobTimer as RuntimeJobTimer } from '@/core/jobs/runtime/job-timer.js';
import { SymlinkSafeJobDirectoryPreparer } from '@/core/jobs/persistence/symlink-safe-job-directory-preparer.js';

/**
 * Builds isolated persistent job managers from runtime dependencies.
 */
export class JobManagerFactory implements BaseJobManagerFactory {
  private readonly dependencies: Ro<RuntimeJobManagerFactoryDependencies>;

  /**
   * Creates the job manager factory instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<RuntimeJobManagerFactoryDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Creates the configured value.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  public create(options: Ro<JobManagerOptions> = {}): JobManager {
    const limits: JobLimits = new ConfiguredJobLimitsResolver().resolve(options);
    const directory: string = new RuntimeJobDirectoryResolver(this.dependencies.runtime)
      .resolve(options.dir);
    return this.createManager(limits, this.createStore(directory));
  }

  /**
   * Creates the manager.
   *
   * @param limits The limits input.
   * @param store The store input.
   * @returns The resulting value.
   */
  private createManager(limits: Ro<JobLimits>, store: AtomicJobStore): JobManager {
    const cleaner: CleanupErrorTolerator = new CleanupErrorTolerator();
    const timer: RuntimeJobTimer = new RuntimeJobTimer(this.dependencies.runtime);
    const snapshotter: JobRecordSnapshotter = new JobRecordSnapshotter();
    const bounder: BoundedJobResultBounder = new BoundedJobResultBounder({
      maxResultBytes: limits.maxResultBytes,
      truncator: new ByteSafeUtf8Truncator(),
    });
    const executor: BoundedBackgroundJobExecutor = new BoundedBackgroundJobExecutor(bounder);
    return new PersistentJobManager(new JobManagerServices({
      admission: new LimitJobAdmissionPolicy(limits.limit),
      cleaner,
      counter: new RunningJobCounter(),
      errors: this.dependencies.errors,
      executor,
      limits,
      retention: new RetainedJobCapacityPolicy({
        cleaner,
        store,
        timer,
      }),
      snapshotter,
      store,
      timer,
      waiter: new RuntimeJobCompletionWaiter({ runtime: this.dependencies.runtime }),
      waitResults: new JobWaitResultBuilder(snapshotter),
    }));
  }

  /**
   * Creates the store.
   *
   * @param directory The directory input.
   * @returns The resulting value.
   */
  private createStore(directory: string): AtomicJobStore {
    const calls: ErrorMappingFsCallRunner = new ErrorMappingFsCallRunner(this.dependencies.errors);
    return new AtomicJobStore({
      calls,
      directory,
      preparer: new SymlinkSafeJobDirectoryPreparer({
        calls,
        runtime: this.dependencies.runtime,
      }),
      runtime: this.dependencies.runtime,
    });
  }
}

/**
 * Collaborators required by the runtime job manager factory.
 */
interface RuntimeJobManagerFactoryDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
