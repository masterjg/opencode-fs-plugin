import type { UnzipOptions } from './unzip-options.js';

/** Input for the `unzip` tool. */
export interface UnzipInput extends UnzipOptions {
  readonly archive: string;
}
