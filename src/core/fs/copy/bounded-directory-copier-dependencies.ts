import type { CopyDestinationDependencies } from './copy-destination-dependencies.js';
import type { FsCallRunner } from '../paths/fs-call-runner.js';
import type { ParentDirectoryEnsurer } from './parent-directory-ensurer.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the bounded directory copier. */
export interface BoundedDirectoryCopierDependencies extends CopyDestinationDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly ensurer: Ro<ParentDirectoryEnsurer>;
}
