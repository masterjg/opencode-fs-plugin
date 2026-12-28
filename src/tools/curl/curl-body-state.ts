import type { CurlChecksumBodyHasher } from './curl-checksum-body-hasher.js';

/** Byte counter and digester shared across response body chunks. */
export interface CurlBodyState {
  readonly add: (bytes: number) => void;
  readonly bytes: () => number;
  readonly digester: CurlChecksumBodyHasher;
}
