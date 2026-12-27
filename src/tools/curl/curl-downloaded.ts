import type { CurlBodyDigests } from './curl-result.js';

/** Result of downloading a response body to disk. */
export interface CurlDownloaded extends CurlBodyDigests {
  readonly bytes: number;
}
