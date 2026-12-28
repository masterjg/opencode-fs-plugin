import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the strings tool. */
export interface StringsInput extends PathsInput {
  readonly minLength?: number;
}
