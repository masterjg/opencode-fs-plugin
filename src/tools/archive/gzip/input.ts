import type { GzipTransformInput } from '@/core/archive/gzip/transform-input.js';

/** Input for the `gzip` tool. */
export interface GzipInput extends GzipTransformInput {
  readonly level?: number;
}
