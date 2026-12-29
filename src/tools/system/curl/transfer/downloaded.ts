import type { Digests as CurlBodyDigests } from '../body/digests.js';

/** Result of downloading a response body to disk. */
export interface Downloaded extends CurlBodyDigests {
  readonly bytes: number;
}
