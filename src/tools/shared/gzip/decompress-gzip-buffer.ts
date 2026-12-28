import {
  gunzip,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import type { Buf } from '@/core/support/readonly/buf.js';
import { ErrorNormalizingService } from '@/core/support/errors/error-normalizing-service.js';
import type { GzipDecompressing } from './gzip-decompressing.js';
import { promisify } from 'node:util';
import type { Ro } from '@/core/support/readonly/ro.js';

type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;

const gunzipAsync: Zipper = promisify(gunzip);

/** Node zlib-backed gzip buffer decompressor with stable error mapping. */
export class NodeGzipDecompressor extends ErrorNormalizingService implements GzipDecompressing {
  public async decompress(data: Buf): Promise<Buffer> {
    try {
      return await gunzipAsync(data);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
