import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the `tar` tool.
 */
export interface Input extends PathsInput {
  readonly archive: string;
  readonly directory?: string;
  readonly exclude?: readonly string[];
  readonly gzip?: boolean;
  readonly input?: string;
  readonly member?: string;
  readonly mode: 'create' | 'list' | 'extract';
  readonly stripComponents?: number;
  readonly verbose?: boolean;
}
