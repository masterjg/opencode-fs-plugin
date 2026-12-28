import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `rmdir` tool. */
export interface RmdirInput extends PathsInput {
  readonly ignoreNonEmpty?: boolean;
  readonly parents?: boolean;
  readonly paths: readonly string[];
  readonly verbose?: boolean;
}
