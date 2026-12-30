import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Writer as ZipWriter } from '@/core/archive/zip/writing/writer.js';

/**
 * Finalizes yazl writers and collects their output stream into a buffer.
 */
export class WriterFinisher {
  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  /**
   * Handles the finish operation.
   *
   * @param writer The writer input.
   * @returns The resulting value.
   */
  public async finish(writer: Ro<ZipWriter>): Promise<Buffer> {
    writer.end();
    return await this.reader.collect(writer.outputStream);
  }
}
