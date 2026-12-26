import type { BufferOrStreamDataWriterDependencies } from './buffer-or-stream-data-writer-dependencies.js';
import type { FileHandle } from 'node:fs/promises';
import { NO_VALUE } from '../../support/absent/no-value.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { StreamDataWriter } from './stream-data-writer.js';

/** Data writer dispatching buffers and async iterables to full-buffer writes. */
export class BufferOrStreamDataWriter implements StreamDataWriter {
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
