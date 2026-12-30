import type { PathInput } from '@/core/input/path-input.js';

/**
 * Input for the cat tool.
 */
export interface Input extends PathInput {
  readonly number?: boolean;
  readonly numberNonBlank?: boolean;
  readonly showEnds?: boolean;
  readonly showNonPrinting?: boolean;
  readonly showTabs?: boolean;
  readonly squeezeBlank?: boolean;
}
