import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Buf } from '@/core/readonly/buf.js';
import type { ChunkWriter } from '@/core/fs/output/chunk-writer.js';
import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Writes buffers completely by looping over partial chunk writes.
 */
export class RecursiveCompleteBufferWriter {
  private readonly dependencies: Ro<RecursiveCompleteBufferWriterDependencies>;

  /**
   * Creates the recursive complete buffer writer instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<RecursiveCompleteBufferWriterDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Writes the configured value.
   *
   * @param handle The handle input.
   * @param data The data input.
   * @param position The position input.
   * @param signal The signal input.
   */
  public async write(
    handle: Ro<FileHandle>,
    data: Buf,
    position?: number,
    signal?: Ro<AbortSignal>,
  ): Promise<void> {
    await this.writeStep(
      handle,
      data,
      position,
      signal,
      SequenceIndexes.first,
    );
  }

  /**
   * Writes the step.
   *
   * @param handle The handle input.
   * @param data The data input.
   * @param position The position input.
   * @param signal The signal input.
   * @param offset The offset input.
   */
  private async writeStep(
    handle: Ro<FileHandle>,
    data: Buf,
    position: number | undefined,
    signal: Ro<AbortSignal> | undefined,
    offset: number,
  ): Promise<void> {
    this.dependencies.signalChecker.check(signal);
    if (offset >= data.length) {
      return;
    }
    const written: number = await this.dependencies.chunks.write(
      handle,
      data,
      position,
      offset,
    );
    const nextOffset: number = offset + written;
    if (nextOffset < data.length) {
      await this.writeStep(
        handle,
        data,
        position,
        signal,
        nextOffset,
      );
    }
  }
}

/**
 * Collaborators required by the recursive complete-buffer writer.
 */
interface RecursiveCompleteBufferWriterDependencies {
  readonly chunks: Ro<ChunkWriter>;
  readonly signalChecker: Ro<AbortSignalChecking>;
}
