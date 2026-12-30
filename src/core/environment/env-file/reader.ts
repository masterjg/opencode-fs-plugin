import type { Buf } from '@/core/readonly/buf.js';

/**
 * Binary reader contract satisfied by async file handles.
 */
export interface Reader {
  readonly read: (
    buffer: Buf,
    offset: number,
    length: number,
    position: number,
  ) => Promise<{ readonly bytesRead: number }>;
}
