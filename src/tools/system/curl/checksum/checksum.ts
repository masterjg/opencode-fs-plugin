import type { CurlChecksumAlgorithm } from './algorithm.js';

/** Parsed expected checksum for a curl response body. */
export interface CurlChecksum {
  readonly algorithm: CurlChecksumAlgorithm;
  readonly digest: string;
}
