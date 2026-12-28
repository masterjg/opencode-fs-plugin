import type { PathInput } from '@/core/input/path-input.js';

/** Input for the sed tool. */
export interface SedInput extends PathInput {
  readonly expression?: string;
  readonly expressions?: readonly string[];
  readonly extendedRegexp?: boolean;
  readonly inPlace?: boolean;
  readonly quiet?: boolean;
  readonly script?: string;
}
