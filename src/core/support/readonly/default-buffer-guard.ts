import type { Buf } from './buf.js';
import type { BufferGuard } from './buffer-guard.js';
import type { Ro } from './ro.js';

/** Default Buffer guard backed by Buffer.isBuffer. */
export class DefaultBufferGuard implements BufferGuard {
  private readonly isBuffer: (value: unknown) => boolean = Buffer.isBuffer.bind(Buffer);

  public isBufferValue(value: Ro<Buffer | AsyncIterable<Buffer>>): value is Buf {
    return this.isBuffer(value);
  }
}
