import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Reader as EnvFileReader } from '@/core/environment/env-file/reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const OVERFLOW_PROBE_BYTES = 1;

/**
 * Reads env files in async chunks and rejects content over the byte cap.
 */
export class BoundedEnvFileBytesReader {
  /**
   * Reads the configured value.
   *
   * @param handle The handle input.
   * @param maxBytes The max bytes input.
   * @param label The label input.
   * @returns The resulting value.
   */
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

  /**
   * Reads the chunk.
   *
   * @param handle The handle input.
   * @param buffer The buffer input.
   * @param total The total input.
   * @returns The resulting value.
   */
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
