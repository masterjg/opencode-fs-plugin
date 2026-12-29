import type { FilesInput } from '@/core/input/files-input.js';
import type { Algorithm as HashAlgorithm } from './algorithm.js';

/** Validated input for the hash tool. */
export interface Input extends FilesInput {
  readonly algorithm?: HashAlgorithm;
  readonly tag?: boolean;
}
