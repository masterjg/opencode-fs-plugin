import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the shuf tool.
 */
export interface Input extends PathsInput {
  readonly headCount?: number;
  readonly zeroTerminated?: boolean;
}
