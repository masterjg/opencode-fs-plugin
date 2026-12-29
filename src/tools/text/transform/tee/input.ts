import type { PathInput } from '@/core/input/path-input.js';

/** Input for the tee tool. */
export interface TeeInput extends PathInput {
  readonly append?: boolean;
  readonly content?: string;
}
