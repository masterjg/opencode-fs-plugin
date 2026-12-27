import type { LsOptions } from './ls-options.js';

/** Input for the ls tool, including path aliases and listing flags. */
export interface LsInput extends LsOptions {
  readonly path?: string;
  readonly paths?: readonly string[];
}
