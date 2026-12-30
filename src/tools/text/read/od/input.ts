import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the od tool.
 */
export interface Input extends PathsInput {
  readonly length?: number;
  readonly offset?: number;
  readonly width?: number;
}
