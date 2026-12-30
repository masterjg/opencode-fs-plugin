import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the df tool.
 */
export interface Input extends PathsInput {
  readonly all?: boolean;
  readonly human?: boolean;
  readonly inodes?: boolean;
  readonly printType?: boolean;
}
