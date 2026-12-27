import type { CopyDirectoryRequest } from './copy-directory-request.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Copies one directory tree according to a copy request. */
export interface DirectoryCopier {
  readonly copyDirectory: (request: Ro<CopyDirectoryRequest>) => Promise<number>;
}
