import type { Buf } from '@/core/support/readonly/buf.js';

/** Decompresses a gzip buffer. */
export interface GzipDecompressing {
  readonly decompress: (data: Buf) => Promise<Buffer>;
}
