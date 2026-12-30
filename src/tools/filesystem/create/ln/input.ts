import type { SourcesInput } from '@/core/input/sources-input.js';

/**
 * Input for the `ln` tool.
 */
export interface Input extends SourcesInput {
  readonly destination: string;
  readonly force?: boolean;
  readonly noDereference?: boolean;
  readonly relative?: boolean;
  readonly symbolic?: boolean;
  readonly verbose?: boolean;
}
