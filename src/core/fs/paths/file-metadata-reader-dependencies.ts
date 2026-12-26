import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';

/** Collaborators required by the runtime file-metadata reader. */
export interface FileMetadataReaderDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
