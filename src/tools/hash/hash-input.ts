import type { FilesInput } from '@/core/input/files-input.js';
import type { HashAlgorithm } from './hash-algorithm.js';

/** Validated input for the hash tool. */
export interface HashInput extends FilesInput {
  readonly algorithm?: HashAlgorithm;
  readonly tag?: boolean;
}
