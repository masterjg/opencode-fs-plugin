import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the `ar` tool.
 */
export interface Input extends PathsInput {
  readonly archive: string;
  readonly directory?: string;
  readonly members?: readonly string[];
  readonly mode: 'create' | 'list' | 'extract';
}
