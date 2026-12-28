import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the head tool. */
export interface HeadInput extends PathsInput {
  readonly bytes?: number;
  readonly lines?: number;
  readonly quiet?: boolean;
  readonly skip?: number;
  readonly verbose?: boolean;
}
