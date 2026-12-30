import {
  gunzip,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import type { Buf } from '@/core/readonly/buf.js';
import { NormalizingService as ErrorNormalizingService } from '@/core/errors/normalizing-service.js';
import { promisify } from 'node:util';
import type { Ro } from '@/core/readonly/ro.js';

type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;

const gunzipAsync: Zipper = promisify(gunzip);

/**
 * Node zlib-backed gzip buffer decompressor with stable error mapping.
 */
export class NodeGzipDecompressor extends ErrorNormalizingService {
  /**
   * Handles the decompress operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public async decompress(data: Buf): Promise<Buffer> {
    try {
      return await gunzipAsync(data);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
