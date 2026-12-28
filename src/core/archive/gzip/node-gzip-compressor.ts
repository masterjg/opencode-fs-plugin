import {
  gzip,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { GzipCompressing } from './gzip-compressing.js';
import { promisify } from 'node:util';
import type { Ro } from '@/core/support/readonly/ro.js';

type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;

const gzipAsync: Zipper = promisify(gzip);

/** Node zlib-backed gzip buffer compressor. */
export class NodeGzipCompressor implements GzipCompressing {
  private readonly gzip: Zipper = gzipAsync;

  public async compress(data: Buf, level: number): Promise<Buffer> {
    return await this.gzip(data, { level });
  }
}
