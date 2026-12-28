import type { PathsInput } from './paths-input.js';

/** Input accepting either one path or a path list. */
export interface PathInput extends PathsInput {
  readonly path?: string;
}
