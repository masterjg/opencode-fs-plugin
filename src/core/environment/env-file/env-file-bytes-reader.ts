import type { EnvFileReader } from './env-file-reader.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Reads bounded binary content from an async file reader. */
export interface EnvFileBytesReader {
  readonly read: (
    handle: Ro<EnvFileReader>,
    maxBytes: number,
    label: string,
  ) => Promise<Buffer>;
}
