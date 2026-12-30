import type { Buf } from '@/core/readonly/buf.js';
import { NodeGzipCompressor } from '@/core/archive/gzip/node-gzip-compressor.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

const SUFFIX = '.gz';

/**
 * Gzip transform mode adding `.gz` destinations and compression.
 */
export class Transform implements TransformMode {
  private readonly compressor: NodeGzipCompressor;

  private readonly level: number;

  private readonly suffix: string = SUFFIX;

  /**
   * Creates the transform instance.
   *
   * @param level The level input.
   * @param compressor The compressor input.
   */
  public constructor(level: number, compressor: NodeGzipCompressor = new NodeGzipCompressor()) {
    this.compressor = compressor;
    this.level = level;
  }

  /**
   * Handles the destination operation.
   *
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public destination(requested: string): string {
    return `${requested}${this.suffix}`;
  }

  /**
   * Handles the transform operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public async transform(data: Buf): Promise<Buffer> {
    return await this.compressor.compress(data, this.level);
  }
}
