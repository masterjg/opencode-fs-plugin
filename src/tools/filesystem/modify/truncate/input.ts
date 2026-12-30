import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the `truncate` tool.
 */
export interface Input extends PathsInput {
  readonly noCreate?: boolean;
  readonly noDereference?: boolean;
  readonly paths: readonly string[];
  readonly reference?: string;
  readonly size?: string;
}
