import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the base64 tool. */
export interface Base64Input extends PathsInput {
  readonly decode?: boolean;
  readonly ignoreGarbage?: boolean;
  readonly wrap?: number;
}
