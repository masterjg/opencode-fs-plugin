import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the `file` tool.
 */
export interface Input extends PathsInput {
  readonly mime?: boolean;
  readonly paths: readonly string[];
}
