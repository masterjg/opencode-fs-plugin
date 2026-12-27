import type { FsCallRunner } from '../paths/fs-call-runner.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';

/** Collaborators required by the runtime parent-directory ensurer. */
export interface RuntimeParentDirectoryEnsurerDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
