import type { FileHandle } from 'node:fs/promises';
import { NO_VALUE } from '../../support/absent/no-value.js';
import type { NodeBufferGuard } from '../../support/readonly/node-buffer-guard.js';
import type { RecursiveCompleteBufferWriter } from './recursive-complete-buffer-writer.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Data writer dispatching buffers and async iterables to full-buffer writes. */
export class BufferOrStreamDataWriter {
  private readonly dependencies: Ro<BufferOrStreamDataWriterDependencies>;

  public constructor(dependencies: Ro<BufferOrStreamDataWriterDependencies>) {
    this.dependencies = dependencies;
  }

  public async write(
    handle: Ro<FileHandle>,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    signal?: Ro<AbortSignal>,
  ): Promise<void> {
    if (this.dependencies.bufferGuard.isBufferValue(data)) {
      await this.dependencies.writer.write(
        handle,
        data,
        NO_VALUE,
        signal,
      );
      return;
    }
    for await (const chunk of data) {
      await this.dependencies.writer.write(
        handle,
        chunk,
        NO_VALUE,
        signal,
      );
    }
  }
}

/** Collaborators required by the buffer-or-stream data writer. */
interface BufferOrStreamDataWriterDependencies {
  readonly bufferGuard: Ro<NodeBufferGuard>;
  readonly writer: Ro<RecursiveCompleteBufferWriter>;
}
