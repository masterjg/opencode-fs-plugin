import { AtomicJobStore } from './write-job.js';
import { BoundedBackgroundJobExecutor } from './execute-job.js';
import { BoundedJobResultBounder } from './bound-result.js';
import { ByteSafeUtf8Truncator } from './truncate-utf8.js';
import { CleanupErrorTolerator } from './ignore-cleanup-error.js';
import { ConfiguredJobLimitsResolver } from './resolve-job-limits.js';
import { ErrorMappingFsCallRunner } from '../fs/paths/error-mapping-fs-call-runner.js';
import type { JobLimits } from './job-limits.js';
import type { JobManager } from './job-manager.js';
import type { JobManagerFactory } from './job-manager-factory.js';
import type { JobManagerOptions } from './job-manager-options.js';
import { JobRecordSnapshotter } from './snapshot-job.js';
import type { JobStore } from './job-store.js';
import { JobWaitResultBuilder } from './wait-result.js';
import { LimitJobAdmissionPolicy } from './limit-admission-policy.js';
import { PersistentJobManager } from './persistent-job-manager.js';
import { RetainedJobCapacityPolicy } from './ensure-capacity.js';
import type { Ro } from '../support/readonly/ro.js';
import { RunningJobCounter } from './running-count.js';
import { RuntimeJobCompletionWaiter } from './wait-for-job.js';
import { RuntimeJobDirectoryResolver } from './default-job-dir.js';
import type { RuntimeJobManagerFactoryDependencies } from './runtime-job-manager-factory-dependencies.js';
import { RuntimeJobTimer } from './runtime-job-timer.js';
import { SymlinkSafeJobDirectoryPreparer } from './missing-components.js';

/** Builds isolated persistent job managers from runtime dependencies. */
export class RuntimeJobManagerFactory implements JobManagerFactory {
  private readonly dependencies: Ro<RuntimeJobManagerFactoryDependencies>;

  public constructor(dependencies: Ro<RuntimeJobManagerFactoryDependencies>) {
    this.dependencies = dependencies;
  }

  public create(options: Ro<JobManagerOptions> = {}): JobManager {
    const limits: JobLimits = new ConfiguredJobLimitsResolver().resolve(options);
    const directory: string = new RuntimeJobDirectoryResolver(this.dependencies.runtime)
      .resolve(options.dir);
    return this.createManager(limits, this.createStore(directory));
  }

  private createManager(limits: Ro<JobLimits>, store: JobStore): JobManager {
    const cleaner: CleanupErrorTolerator = new CleanupErrorTolerator();
    const timer: RuntimeJobTimer = new RuntimeJobTimer(this.dependencies.runtime);
    const snapshotter: JobRecordSnapshotter = new JobRecordSnapshotter();
    const bounder: BoundedJobResultBounder = new BoundedJobResultBounder({
      maxResultBytes: limits.maxResultBytes,
      truncator: new ByteSafeUtf8Truncator(),
    });
    const executor: BoundedBackgroundJobExecutor = new BoundedBackgroundJobExecutor(bounder);
    return new PersistentJobManager({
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
    });
  }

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
