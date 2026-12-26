import type { Buf } from '../../support/readonly/buf.js';
import type { EnvFileBytesReader } from './env-file-bytes-reader.js';
import type { EnvFileReader } from './env-file-reader.js';
import { FsError } from '../../support/errors/fs-error.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import { ZERO } from '../../support/numbers/zero.js';

/** Reads env files in async chunks and rejects content over the byte cap. */
export class BoundedEnvFileBytesReader implements EnvFileBytesReader {
  public async read(
    handle: Ro<EnvFileReader>,
    maxBytes: number,
    label: string,
  ): Promise<Buffer> {
    const buffer: Buffer = Buffer.allocUnsafe(maxBytes + ONE);
    const total: number = await this.readChunk(
      handle,
      buffer,
      ZERO,
    );
    if (total > maxBytes) {
      throw new FsError(`${label}: env file exceeds ${String(maxBytes)} bytes.`, 'invalid');
    }
    return buffer.subarray(ZERO, total);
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
    if (bytesRead === ZERO) {
      return total;
    }
    return await this.readChunk(
      handle,
      buffer,
      total + bytesRead,
    );
  }
}
