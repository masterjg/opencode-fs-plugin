import type { TransformInput as GzipTransformInput } from '@/core/archive/gzip/transform-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

/**
 * Request passed to one gzip-style transform execution.
 */
export interface Request {
  readonly input: GzipTransformInput;
  readonly io: IO;
  readonly mode: TransformMode;
}
