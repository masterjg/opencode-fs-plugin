import type { HashAlgorithm } from './hash-algorithm.js';

/** Validated input for the hash tool. */
export interface HashInput {
  readonly algorithm?: HashAlgorithm;
  readonly files?: readonly string[];
  readonly path?: string;
  readonly paths?: readonly string[];
  readonly tag?: boolean;
}
