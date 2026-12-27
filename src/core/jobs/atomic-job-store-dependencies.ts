import type { FsCallRunner } from '../fs/paths/fs-call-runner.js';
import type { JobDirectoryPreparer } from './job-directory-preparer.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Collaborators required by the atomic job status store. */
export interface AtomicJobStoreDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly directory: string;
  readonly preparer: Ro<JobDirectoryPreparer>;
  readonly runtime: Ro<Runtime>;
}
