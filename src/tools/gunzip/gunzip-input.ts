import type { GzipTransformInput } from '@/core/archive/gzip/gzip-transform-input.js';

/** Input for the `gunzip` tool. */
export interface GunzipInput extends GzipTransformInput {
  readonly suffix?: string;
}
