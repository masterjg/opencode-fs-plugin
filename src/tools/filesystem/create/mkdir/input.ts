import type { PathInput } from '@/core/input/path-input.js';

/** Input for the `mkdir` tool. */
export interface MkdirInput extends PathInput {
  readonly mode?: string;
  readonly parents?: boolean;
  readonly verbose?: boolean;
}
