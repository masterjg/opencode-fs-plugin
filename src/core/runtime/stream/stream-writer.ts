import type { Ro } from '../../support/readonly/ro.js';

/** Async byte-stream writing operations shared by tools. */
export interface StreamWriter {
  writeAll: (
    path: string,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    append?: boolean,
  ) => Promise<void>;
}
