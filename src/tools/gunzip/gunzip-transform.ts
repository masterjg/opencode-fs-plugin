import type { Buf } from '@/core/support/readonly/buf.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { GzipDecompressing } from '@/tools/shared/gzip/gzip-decompressing.js';
import { NodeGzipDecompressor } from '@/tools/shared/gzip/node-gzip-decompressor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TransformMode } from '@/tools/shared/gzip/transform-mode.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Gunzip transform mode stripping a suffix and decompressing gzip data. */
export class GunzipTransform implements TransformMode {
  private readonly decompressor: Ro<GzipDecompressing>;

  private readonly suffix: string;

  private readonly zero: number = ZERO;

  public constructor(suffix: string, decompressor: Ro<GzipDecompressing> = new NodeGzipDecompressor()) {
    this.decompressor = decompressor;
    this.suffix = suffix;
  }

  public destination(requested: string): string {
    if (!requested.endsWith(this.suffix)) {
      throw new FsError(`"${requested}" does not end with ${this.suffix}.`, 'invalid');
    }
    return requested.slice(this.zero, -this.suffix.length);
  }

  public async transform(data: Buf): Promise<Buffer> {
    return await this.decompressor.decompress(data);
  }
}
