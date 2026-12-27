import type { GunzipOptions } from './gunzip-options.js';

/** Input for the `gunzip` tool. */
export interface GunzipInput extends GunzipOptions {
  readonly paths?: readonly string[];
}
