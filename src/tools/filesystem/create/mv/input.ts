import type { SourcesInput } from '@/core/input/sources-input.js';

/**
 * Input for the `mv` tool.
 */
export interface Input extends SourcesInput {
  readonly destination: string;
  readonly force?: boolean;
  readonly noClobber?: boolean;
  readonly update?: boolean;
  readonly verbose?: boolean;
}
