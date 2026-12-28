import type { ArchiveCreateInputReading } from './archive-create-input-reading.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';

const REQUIRED_MESSAGE = 'create requires paths, input, or stdin.';
const STRING_MESSAGE = 'input must be a string.';

/** Reads archive input bytes from inline text or stdin with validation. */
export class ArchiveInputByteReader implements ArchiveCreateInputReading {
  private readonly reader: Ro<StreamReader> = new BufferedStreamReader(new ErrnoErrorNormalizer());

  public async read(
    input: Ro<{ readonly input?: unknown }>,
    io: Ro<IO>,
  ): Promise<Buffer> {
    if (typeof input.input === 'undefined' && typeof io.stdin === 'undefined') {
      throw new FsError(REQUIRED_MESSAGE, 'invalid');
    }
    if (typeof io.stdin === 'undefined') {
      if (typeof input.input !== 'string') {
        throw new FsError(STRING_MESSAGE, 'invalid');
      }
      return Buffer.from(input.input, 'utf8');
    }
    return await this.reader.collect(io.stdin);
  }
}
