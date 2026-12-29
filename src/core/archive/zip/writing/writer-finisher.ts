import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';

import type { Writer as ZipWriter } from './writer.js';

/** Finalizes yazl writers and collects their output stream into a buffer. */
export class WriterFinisher {
  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  public async finish(writer: Ro<ZipWriter>): Promise<Buffer> {
    writer.end();
    return await this.reader.collect(writer.outputStream);
  }
}
