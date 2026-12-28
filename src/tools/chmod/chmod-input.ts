import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `chmod` tool. */
export interface ChmodInput extends PathsInput {
  readonly changes?: boolean;
  readonly mode?: string;
  readonly noDereference?: boolean;
  readonly paths: readonly string[];
  readonly recursive?: boolean;
  readonly reference?: string;
  readonly silent?: boolean;
  readonly verbose?: boolean;
}
