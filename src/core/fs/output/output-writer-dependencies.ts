import type { AbortSignalChecking } from '../../runtime/abort/abort-signal-checking.js';
import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { OutputBoundaryResolver } from './output-boundary-resolver.js';
import type { OutputFileOpener } from './output-file-opener.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { StreamDataWriter } from './stream-data-writer.js';

/** Collaborators required by the safe output writer. */
export interface OutputWriterDependencies {
  readonly abortChecker: Ro<AbortSignalChecking>;
  readonly boundaryResolver: Ro<OutputBoundaryResolver>;
  readonly dataWriter: Ro<StreamDataWriter>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly opener: Ro<OutputFileOpener>;
}
