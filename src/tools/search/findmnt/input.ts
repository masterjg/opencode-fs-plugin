import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the findmnt tool.
 */
export interface Input extends PathsInput {
  readonly fsType?: string;
  readonly noHeader?: boolean;
}
