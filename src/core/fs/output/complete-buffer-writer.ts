import type { Buf } from '../../support/readonly/buf.js';
import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '../../support/readonly/ro.js';

/** Writes an entire buffer to a file handle before resolving. */
export interface CompleteBufferWriter {
  readonly write: (
    handle: Ro<FileHandle>,
    data: Buf,
    position?: number,
    signal?: Ro<AbortSignal>,
  ) => Promise<void>;
}
