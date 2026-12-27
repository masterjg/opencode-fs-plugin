import type { GzipOptions } from './gzip-options.js';

/** Input for the `gzip` tool. */
export interface GzipInput extends GzipOptions {
  readonly paths?: readonly string[];
}
