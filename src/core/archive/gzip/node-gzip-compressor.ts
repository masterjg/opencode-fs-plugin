import {
  gzip,
  type InputType,
  type ZlibOptions,
} from 'node:zlib';
import type { Buf } from '@/core/readonly/buf.js';
import { promisify } from 'node:util';
import type { Ro } from '@/core/readonly/ro.js';

type Zipper = (buffer: Ro<InputType>, options?: Ro<ZlibOptions>) => Promise<Buffer>;

const gzipAsync: Zipper = promisify(gzip);

/**
 * Node zlib-backed gzip buffer compressor.
 */
export class NodeGzipCompressor {
  private readonly gzip: Zipper = gzipAsync;

  /**
   * Handles the compress operation.
   *
   * @param data The data input.
   * @param level The level input.
   * @returns The resulting value.
   */
  public async compress(data: Buf, level: number): Promise<Buffer> {
    return await this.gzip(data, { level });
  }
}
