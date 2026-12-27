import {
  gunzip,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import type { Buf } from '@/core/support/readonly/buf.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { GzipDecompressing } from './gzip-decompressing.js';
import { promisify } from 'node:util';
import type { Ro } from '@/core/support/readonly/ro.js';

type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;

const gunzipAsync: Zipper = promisify(gunzip);

/** Node zlib-backed gzip buffer decompressor with stable error mapping. */
export class NodeGzipDecompressor implements GzipDecompressing {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }

  public async decompress(data: Buf): Promise<Buffer> {
    try {
      return await gunzipAsync(data);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
