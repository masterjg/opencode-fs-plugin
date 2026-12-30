import type { Algorithm as CurlChecksumAlgorithm } from '@/tools/system/curl/checksum/algorithm.js';

/**
 * Parsed expected checksum for a curl response body.
 */
export interface Checksum {
  readonly algorithm: CurlChecksumAlgorithm;
  readonly digest: string;
}
