import type { ReadlinkMode } from './readlink-mode.js';

/** Input for the `readlink` tool. */
export interface ReadlinkInput {
  readonly mode?: ReadlinkMode;
  readonly noNewline?: boolean;
  readonly paths: readonly string[];
}
