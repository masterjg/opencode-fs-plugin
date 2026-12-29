import type { FileHandle } from 'node:fs/promises';
import type { Ro } from '../../support/readonly/ro.js';

/** Reads validated UTF-8 text from an opened env-file handle. */
export interface EnvFileTextReader {
  readonly read: (handle: Ro<FileHandle>, label: string) => Promise<string>;
}
