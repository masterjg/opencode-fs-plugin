import type { FsCallRunner } from '../fs/paths/fs-call-runner.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Collaborators required by the symlink-safe job directory preparer. */
export interface JobDirectoryPreparerDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
