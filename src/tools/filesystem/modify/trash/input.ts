import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the `trash` tool.
 */
export interface Input extends PathsInput {
  readonly force?: boolean;
  readonly paths: readonly string[];
}
