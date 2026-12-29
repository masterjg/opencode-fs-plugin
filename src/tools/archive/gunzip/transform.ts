import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NodeGzipDecompressor } from '@/core/archive/gzip/node-gzip-decompressor.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

/** Gunzip transform mode stripping a suffix and decompressing gzip data. */
export class Transform implements TransformMode {
  private readonly decompressor: NodeGzipDecompressor;

  private readonly suffix: string;

  private readonly zero: number = Digits.zero;

  public constructor(suffix: string, decompressor: NodeGzipDecompressor = new NodeGzipDecompressor()) {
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
