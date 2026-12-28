import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `zip` tool. */
export interface ZipInput extends PathsInput {
  readonly archive: string;
  readonly input?: string;
  readonly level?: number;
  readonly member?: string;
}
