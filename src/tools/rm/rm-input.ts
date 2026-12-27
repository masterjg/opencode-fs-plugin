import type { RmOptions } from './rm-options.js';

/** Input for the `rm` tool. */
export interface RmInput extends RmOptions {
  readonly paths: readonly string[];
}
