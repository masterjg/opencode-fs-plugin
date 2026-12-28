import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `gunzip` tool. */
export interface GunzipInput extends PathsInput {
  readonly force?: boolean;
  readonly keep?: boolean;
  readonly stdout?: boolean;
  readonly suffix?: string;
}
