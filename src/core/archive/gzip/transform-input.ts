import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Shared input fields for gzip-style transforms.
 */
export interface TransformInput extends PathsInput {
  readonly force?: boolean;
  readonly keep?: boolean;
  readonly stdout?: boolean;
}
