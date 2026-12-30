import type { Buf } from '@/core/readonly/buf.js';
import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Writes one contiguous buffer segment to an open file handle.
 */
export interface ChunkWriter {
  readonly write: (
    handle: Ro<FileHandle>,
    data: Buf,
    position: number | undefined,
    offset: number,
  ) => Promise<number>;
}
