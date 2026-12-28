import { AtomicJobStore } from './atomic-job-store.js';
import { BoundedBackgroundJobExecutor } from './bounded-background-job-executor.js';
import { BoundedJobResultBounder } from './bounded-job-result-bounder.js';
import { ByteSafeUtf8Truncator } from './byte-safe-utf8-truncator.js';
import { CleanupErrorTolerator } from './cleanup-error-tolerator.js';
import { ConfiguredJobLimitsResolver } from './configured-job-limits-resolver.js';
import { ErrorMappingFsCallRunner } from '../fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import type { JobLimits } from './job-limits.js';
import type { JobManager } from './job-manager.js';
import type { JobManagerFactory } from './job-manager-factory.js';
import type { JobManagerOptions } from './job-manager-options.js';
import { JobManagerServices } from './job-manager-services.js';
import { JobRecordSnapshotter } from './job-record-snapshotter.js';
import { JobWaitResultBuilder } from './job-wait-result-builder.js';
import { LimitJobAdmissionPolicy } from './limit-job-admission-policy.js';
import { PersistentJobManager } from './persistent-job-manager.js';
import { RetainedJobCapacityPolicy } from './retained-job-capacity-policy.js';
import type { Ro } from '../support/readonly/ro.js';
import { RunningJobCounter } from './running-job-counter.js';
import type { Runtime } from '../runtime/runtime.js';
import { RuntimeJobCompletionWaiter } from './runtime-job-completion-waiter.js';
import { RuntimeJobDirectoryResolver } from './runtime-job-directory-resolver.js';
import { RuntimeJobTimer } from './runtime-job-timer.js';
import { SymlinkSafeJobDirectoryPreparer } from './symlink-safe-job-directory-preparer.js';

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

/** Collaborators required by the runtime job manager factory. */
interface RuntimeJobManagerFactoryDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
