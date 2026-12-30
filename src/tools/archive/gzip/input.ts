import type { TransformInput as GzipTransformInput } from '@/core/archive/gzip/transform-input.js';

/**
 * Input for the `gzip` tool.
 */
export interface Input extends GzipTransformInput {
  readonly level?: number;
}
