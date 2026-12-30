import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';

/**
 * Result of downloading a response body to disk.
 */
export interface Downloaded extends CurlBodyDigests {
  readonly bytes: number;
}
