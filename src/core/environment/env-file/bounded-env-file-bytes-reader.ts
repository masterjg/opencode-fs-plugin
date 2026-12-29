import type { Buf } from '../../support/readonly/buf.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Reader as EnvFileReader } from './reader.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const OVERFLOW_PROBE_BYTES = 1;

/** Reads env files in async chunks and rejects content over the byte cap. */
export class BoundedEnvFileBytesReader {
  public async read(
    handle: Ro<EnvFileReader>,
    maxBytes: number,
    label: string,
  ): Promise<Buffer> {
    const buffer: Buffer = Buffer.allocUnsafe(maxBytes + OVERFLOW_PROBE_BYTES);
    const total: number = await this.readChunk(
      handle,
      buffer,
      SequenceIndexes.first,
    );
    if (total > maxBytes) {
      throw new FsError(`${label}: env file exceeds ${String(maxBytes)} bytes.`, 'invalid');
    }
    return buffer.subarray(SequenceIndexes.first, total);
  }

  private async readChunk(
    handle: Ro<EnvFileReader>,
    buffer: Buf,
    total: number,
  ): Promise<number> {
    if (total >= buffer.length) {
      return total;
    }
    const { bytesRead }: { readonly bytesRead: number } = await handle.read(
      buffer,
      total,
      buffer.length - total,
      total,
    );
    if (bytesRead === CollectionSizes.empty) {
      return total;
    }
    return await this.readChunk(
      handle,
      buffer,
      total + bytesRead,
    );
  }
}
