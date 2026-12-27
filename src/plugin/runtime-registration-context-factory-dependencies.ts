import type { CommandOptionResolver } from '../core/environment/command-option-resolver.js';
import type { ConcurrencyResolver } from '../core/runtime/concurrency/concurrency-resolver.js';
import type { JobManagerFactory } from '../core/jobs/job-manager-factory.js';
import type { ProjectRootLocator } from '../core/sandbox/project-root-locator.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { Runtime } from '../core/runtime/runtime.js';

/** Collaborators required by the runtime registration context factory. */
export interface RuntimeRegistrationContextFactoryDependencies {
  readonly commandOptions: Ro<CommandOptionResolver>;
  readonly concurrency: Ro<ConcurrencyResolver>;
  readonly jobs: Ro<JobManagerFactory>;
  readonly projectRootLocator: Ro<ProjectRootLocator>;
  readonly runtime: Ro<Runtime>;
}
