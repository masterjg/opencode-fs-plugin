import type { Buf } from '@/core/support/readonly/buf.js';

/** Compresses a buffer with a configured compression level. */
export interface GzipCompressing {
  readonly compress: (data: Buf, level: number) => Promise<Buffer>;
}
