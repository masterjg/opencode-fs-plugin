import type { Buf } from '../../support/readonly/buf.js';
import type { ChunkWriter } from './chunk-writer.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { FileHandle } from 'node:fs/promises';
import type { FsCallRunner } from '../paths/operations/fs-call-runner.js';
import { FsError } from '../../support/errors/fs-error.js';
import { NO_VALUE } from '../../support/no-value.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Chunk writer that maps errors and rejects zero-byte writes. */
export class ShortWriteDetectingChunkWriter implements ChunkWriter {
  private readonly dependencies: Ro<ShortWriteDetectingChunkWriterDependencies>;

  public constructor(dependencies: Ro<ShortWriteDetectingChunkWriterDependencies>) {
    this.dependencies = dependencies;
  }

  public async write(
    handle: Ro<FileHandle>,
    data: Buf,
    position: number | undefined,
    offset: number,
  ): Promise<number> {
    const step: { readonly bytesWritten: number } = await this.dependencies.calls.run(
      async (): Promise<{ readonly bytesWritten: number }> => await handle.write(
        data,
        offset,
        data.length - offset,
        typeof position === 'undefined' ? NO_VALUE : position + offset,
      ),
    );
    if (step.bytesWritten === CollectionSizes.empty) {
      throw new FsError('Short write: no bytes written.', 'io');
    }
    return step.bytesWritten;
  }
}

/** Collaborators required by the short-write-detecting chunk writer. */
interface ShortWriteDetectingChunkWriterDependencies {
  readonly calls: Ro<FsCallRunner>;
}
