import type { PathInput } from '@/core/input/path-input.js';

/**
 * Input accepting explicit files or path aliases.
 */
export interface FilesInput extends PathInput {
  readonly files?: readonly string[];
}
