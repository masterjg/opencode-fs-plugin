import type { Buf } from '@/core/readonly/buf.js';

import type { Ro } from '@/core/readonly/ro.js';

/** Buffer guard backed by Buffer.isBuffer. */
export class NodeBufferGuard {
  private readonly isBuffer: (value: unknown) => boolean = Buffer.isBuffer.bind(Buffer);

  public isBufferValue(value: Ro<Buffer | AsyncIterable<Buffer>>): value is Buf {
    return this.isBuffer(value);
  }
}
