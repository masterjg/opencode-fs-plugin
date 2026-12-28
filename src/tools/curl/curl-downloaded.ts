import type { CurlBodyDigests } from './curl-body-digests.js';

/** Result of downloading a response body to disk. */
export interface CurlDownloaded extends CurlBodyDigests {
  readonly bytes: number;
}
