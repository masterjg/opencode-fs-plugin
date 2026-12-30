import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the wc tool.
 */
export interface Input extends PathsInput {
  readonly bytes?: boolean;
  readonly chars?: boolean;
  readonly lines?: boolean;
  readonly maxLineLength?: boolean;
  readonly words?: boolean;
}
