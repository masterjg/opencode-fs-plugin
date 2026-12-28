import type { PathsInput } from '@/core/input/paths-input.js';
import type { ReadlinkMode } from './readlink-mode.js';

/** Input for the `readlink` tool. */
export interface ReadlinkInput extends PathsInput {
  readonly mode?: ReadlinkMode;
  readonly noNewline?: boolean;
  readonly paths: readonly string[];
}
