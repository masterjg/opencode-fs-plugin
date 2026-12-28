import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the fold tool. */
export interface FoldInput extends PathsInput {
  readonly spaces?: boolean;
  readonly width?: number;
}
