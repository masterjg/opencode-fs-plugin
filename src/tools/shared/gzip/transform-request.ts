import type { IO } from '@/core/contracts/io.js';
import type { TransformInput } from './transform-input.js';
import type { TransformMode } from './transform-mode.js';

/** Request passed to one gzip-style transform execution. */
export interface TransformRequest {
  readonly input: TransformInput;
  readonly io: IO;
  readonly mode: TransformMode;
}
