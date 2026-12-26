import type { AbortSignalChecker } from '../traversal/abort-signal-checker.js';
import type { ChunkWriter } from './chunk-writer.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the recursive complete-buffer writer. */
export interface RecursiveCompleteBufferWriterDependencies {
  readonly chunks: Ro<ChunkWriter>;
  readonly signalChecker: Ro<AbortSignalChecker>;
}
