import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the mountpoint tool. */
export interface MountpointInput extends PathsInput {
  readonly paths: readonly string[];
  readonly quiet?: boolean;
}
