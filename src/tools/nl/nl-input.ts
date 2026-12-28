import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the nl tool. */
export interface NlInput extends PathsInput {
  readonly all?: boolean;
  readonly separator?: string;
  readonly start?: number;
  readonly width?: number;
}
