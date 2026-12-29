import { AtomicJobStore } from '../persistence/atomic-job-store.js';
import type { Factory as BaseJobManagerFactory } from '../manager/factory.js';
import { BoundedBackgroundJobExecutor } from '../capacity/bounded-background-job-executor.js';
import { BoundedJobResultBounder } from '../capacity/bounded-job-result-bounder.js';
import { ByteSafeUtf8Truncator } from '../waiting/byte-safe-utf8-truncator.js';
import { CleanupErrorTolerator } from '../waiting/cleanup-error-tolerator.js';
import { ConfiguredJobLimitsResolver } from '../capacity/configured-job-limits-resolver.js';
import { ErrorMappingFsCallRunner } from '../../fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '../../support/errors/normalizer.js';
import type { Limits as JobLimits } from '../capacity/limits.js';
import type { Manager as JobManager } from '../manager/manager.js';
import type { Options as JobManagerOptions } from '../manager/options.js';
import { Services as JobManagerServices } from '../manager/services.js';
import { RecordSnapshotter as JobRecordSnapshotter } from '../persistence/record-snapshotter.js';
import { WaitResultBuilder as JobWaitResultBuilder } from '../waiting/wait-result-builder.js';
import { LimitJobAdmissionPolicy } from '../capacity/limit-job-admission-policy.js';
import { PersistentJobManager } from '../persistence/persistent-job-manager.js';
import { RetainedJobCapacityPolicy } from '../capacity/retained-job-capacity-policy.js';
import type { Ro } from '../../support/readonly/ro.js';
import { RunningJobCounter } from '../capacity/running-job-counter.js';
import type { Runtime } from '../../runtime/runtime.js';
import { JobCompletionWaiter as RuntimeJobCompletionWaiter } from './job-completion-waiter.js';
import { JobDirectoryResolver as RuntimeJobDirectoryResolver } from './job-directory-resolver.js';
import { JobTimer as RuntimeJobTimer } from './job-timer.js';
import { SymlinkSafeJobDirectoryPreparer } from '../persistence/symlink-safe-job-directory-preparer.js';

/** Builds isolated persistent job managers from runtime dependencies. */
export class JobManagerFactory implements BaseJobManagerFactory {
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
