import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the cut tool.
 */
export interface Input extends PathsInput {
  readonly bytes?: string;
  readonly characters?: string;
  readonly complement?: boolean;
  readonly delimiter?: string;
  readonly fields?: string;
  readonly onlyDelimited?: boolean;
  readonly outputDelimiter?: string;
}
