import type { Buf } from '@/core/readonly/buf.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NodeGzipDecompressor } from '@/core/archive/gzip/node-gzip-decompressor.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

/**
 * Gunzip transform mode stripping a suffix and decompressing gzip data.
 */
export class Transform implements TransformMode {
  private readonly decompressor: NodeGzipDecompressor;

  private readonly suffix: string;

  /**
   * Creates the transform instance.
   *
   * @param suffix The suffix input.
   * @param decompressor The decompressor input.
   */
  public constructor(suffix: string, decompressor: NodeGzipDecompressor = new NodeGzipDecompressor()) {
    this.decompressor = decompressor;
    this.suffix = suffix;
  }

  /**
   * Handles the destination operation.
   *
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public destination(requested: string): string {
    if (!requested.endsWith(this.suffix)) {
      throw new FsError(`"${requested}" does not end with ${this.suffix}.`, 'invalid');
    }
    return requested.slice(SequenceIndexes.first, -this.suffix.length);
  }

  /**
   * Handles the transform operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public async transform(data: Buf): Promise<Buffer> {
    return await this.decompressor.decompress(data);
  }
}
