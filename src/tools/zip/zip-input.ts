import type { ZipOptions } from './zip-options.js';

/** Input for the `zip` tool. */
export interface ZipInput extends ZipOptions {
  readonly archive: string;
  readonly paths?: readonly string[];
}
