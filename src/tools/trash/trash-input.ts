import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `trash` tool. */
export interface TrashInput extends PathsInput {
  readonly force?: boolean;
  readonly paths: readonly string[];
}
