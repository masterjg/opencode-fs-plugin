import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '../../support/readonly/ro.js';

/** Writes buffer or async-iterable data to an open output handle. */
export interface StreamDataWriter {
  readonly write: (
    handle: Ro<FileHandle>,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    signal?: Ro<AbortSignal>,
  ) => Promise<void>;
}
