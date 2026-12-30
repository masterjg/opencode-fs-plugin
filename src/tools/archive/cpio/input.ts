import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the `cpio` tool.
 */
export interface Input extends PathsInput {
  readonly archive: string;
  readonly directory?: string;
  readonly input?: string;
  readonly member?: string;
  readonly members?: readonly string[];
  readonly mode: 'create' | 'list' | 'extract';
  readonly verbose?: boolean;
}
