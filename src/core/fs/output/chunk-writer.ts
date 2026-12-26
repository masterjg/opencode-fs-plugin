import type { Buf } from '../../support/readonly/buf.js';
import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '../../support/readonly/ro.js';

/** Writes one contiguous buffer segment to an open file handle. */
export interface ChunkWriter {
  readonly write: (
    handle: Ro<FileHandle>,
    data: Buf,
    position: number | undefined,
    offset: number,
  ) => Promise<number>;
}
