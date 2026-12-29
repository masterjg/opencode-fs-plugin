import type { PathsInput } from '@/core/input/paths-input.js';
import type { Mode as ReadlinkMode } from './mode.js';

/** Input for the `readlink` tool. */
export interface Input extends PathsInput {
  readonly mode?: ReadlinkMode;
  readonly noNewline?: boolean;
  readonly paths: readonly string[];
}
