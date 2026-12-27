import type { Buf } from '@/core/support/readonly/buf.js';
import type { GzipCompressing } from '@/tools/shared/gzip/gzip-compressing.js';
import { NodeGzipCompressor } from '@/tools/shared/gzip/compress-gzip-buffer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TransformMode } from '@/tools/shared/gzip/transform-mode.js';

const SUFFIX = '.gz';

/** Gzip transform mode adding `.gz` destinations and compression. */
export class GzipTransform implements TransformMode {
  private readonly compressor: Ro<GzipCompressing>;

  private readonly level: number;

  private readonly suffix: string = SUFFIX;

  public constructor(level: number, compressor: Ro<GzipCompressing> = new NodeGzipCompressor()) {
    this.compressor = compressor;
    this.level = level;
  }

  public destination(requested: string): string {
    return `${requested}${this.suffix}`;
  }

  public async transform(data: Buf): Promise<Buffer> {
    return await this.compressor.compress(data, this.level);
  }
}
