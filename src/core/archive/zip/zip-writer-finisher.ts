import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';

import type { ZipWriter } from './zip-writer.js';

/** Finalizes yazl writers and collects their output stream into a buffer. */
export class ZipWriterFinisher {
  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  public async finish(writer: Ro<ZipWriter>): Promise<Buffer> {
    writer.end();
    return await this.reader.collect(writer.outputStream);
  }
}
