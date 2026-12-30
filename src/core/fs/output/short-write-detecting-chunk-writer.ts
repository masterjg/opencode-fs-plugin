import type { Buf } from '@/core/readonly/buf.js';
import type { ChunkWriter } from '@/core/fs/output/chunk-writer.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { FileHandle } from 'node:fs/promises';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Chunk writer that maps errors and rejects zero-byte writes.
 */
export class ShortWriteDetectingChunkWriter implements ChunkWriter {
  private readonly dependencies: Ro<ShortWriteDetectingChunkWriterDependencies>;

  /**
   * Creates the short write detecting chunk writer instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<ShortWriteDetectingChunkWriterDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Writes the configured value.
   *
   * @param handle The handle input.
   * @param data The data input.
   * @param position The position input.
   * @param offset The offset input.
   * @returns The resulting value.
   */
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

/**
 * Collaborators required by the short-write-detecting chunk writer.
 */
interface ShortWriteDetectingChunkWriterDependencies {
  readonly calls: Ro<FsCallRunner>;
}
