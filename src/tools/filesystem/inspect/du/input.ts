import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the du tool.
 */
export interface Input extends PathsInput {
  readonly all?: boolean;
  readonly follow?: boolean;
  readonly human?: boolean;
  readonly maxDepth?: number;
  readonly oneFileSystem?: boolean;
  readonly summarize?: boolean;
  readonly total?: boolean;
}
