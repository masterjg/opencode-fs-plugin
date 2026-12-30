import type { PathsInput } from '@/core/input/paths-input.js';
import type { Options as RmOptions } from '@/tools/filesystem/modify/rm/options.js';

/**
 * Input for the `rm` tool.
 */
export interface Input extends RmOptions, PathsInput {
  readonly paths: readonly string[];
}
