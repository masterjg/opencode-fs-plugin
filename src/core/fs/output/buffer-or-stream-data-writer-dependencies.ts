import type { BufferGuard } from '../../support/readonly/buffer-guard.js';
import type { CompleteBufferWriter } from './complete-buffer-writer.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Collaborators required by the buffer-or-stream data writer. */
export interface BufferOrStreamDataWriterDependencies {
  readonly bufferGuard: Ro<BufferGuard>;
  readonly writer: Ro<CompleteBufferWriter>;
}
