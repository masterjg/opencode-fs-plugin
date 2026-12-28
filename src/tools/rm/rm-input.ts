import type { PathsInput } from '@/core/input/paths-input.js';
import type { RmOptions } from './rm-options.js';

/** Input for the `rm` tool. */
export interface RmInput extends RmOptions, PathsInput {
  readonly paths: readonly string[];
}
