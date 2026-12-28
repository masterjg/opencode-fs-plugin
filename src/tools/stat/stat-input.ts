import type { PathInput } from '@/core/input/path-input.js';

/** Input for the stat tool, including path aliases and formatting flags. */
export interface StatInput extends PathInput {
  readonly filesystem?: boolean;
  readonly follow?: boolean;
  readonly format?: string;
  readonly terse?: boolean;
}
