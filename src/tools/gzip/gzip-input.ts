import type { PathsInput } from '@/core/input/paths-input.js';

/** Input for the `gzip` tool. */
export interface GzipInput extends PathsInput {
  readonly force?: boolean;
  readonly keep?: boolean;
  readonly level?: number;
  readonly stdout?: boolean;
}
