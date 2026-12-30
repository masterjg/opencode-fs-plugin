import type { SourcesInput } from '@/core/input/sources-input.js';

/**
 * Input for the `cp` tool.
 */
export interface Input extends SourcesInput {
  readonly archive?: boolean;
  readonly dereference?: boolean;
  readonly destination: string;
  readonly force?: boolean;
  readonly noClobber?: boolean;
  readonly preserve?: boolean;
  readonly recursive?: boolean;
  readonly update?: boolean;
  readonly verbose?: boolean;
}
