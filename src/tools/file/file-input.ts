import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `file` tool. */
export interface FileInput extends PathsInput {
  readonly mime?: boolean;
  readonly paths: readonly string[];
}
