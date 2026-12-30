import type { TransformInput as GzipTransformInput } from '@/core/archive/gzip/transform-input.js';

/**
 * Input for the `gunzip` tool.
 */
export interface Input extends GzipTransformInput {
  readonly suffix?: string;
}
