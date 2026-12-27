import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { FsCallRunner } from '../paths/fs-call-runner.js';
import type { ParentDirectoryEnsurer } from './parent-directory-ensurer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';

/** Collaborators required by the symbolic-link target copier. */
export interface SymlinkTargetCopierDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly ensureParent: Ro<ParentDirectoryEnsurer>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
