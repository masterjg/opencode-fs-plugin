import type { CopyDestinationDependencies } from './copy-destination-dependencies.js';
import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { ParentDirectoryEnsurer } from './parent-directory-ensurer.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the guarded file copier. */
export interface GuardedFileCopierDependencies extends CopyDestinationDependencies {
  readonly ensureParent: Ro<ParentDirectoryEnsurer>;
  readonly errors: Ro<ErrorNormalizer>;
}
