import type { GzipTransformInput } from './gzip-transform-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { TransformMode } from './transform-mode.js';

/** Request passed to one gzip-style transform execution. */
export interface TransformRequest {
  readonly input: GzipTransformInput;
  readonly io: IO;
  readonly mode: TransformMode;
}
