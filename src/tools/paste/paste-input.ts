import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the paste tool. */
export interface PasteInput extends PathsInput {
  readonly delimiters?: string;
  readonly serial?: boolean;
}
