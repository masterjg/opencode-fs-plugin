import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the uniq tool. */
export interface UniqInput extends PathsInput {
  readonly count?: boolean;
  readonly ignoreCase?: boolean;
  readonly repeated?: boolean;
  readonly skipChars?: number;
  readonly skipFields?: number;
  readonly uniqueOnly?: boolean;
}
