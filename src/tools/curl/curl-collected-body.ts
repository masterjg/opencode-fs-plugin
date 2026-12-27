import type { CurlBodyDigests } from './curl-result.js';

/** Fully buffered response body with verified digests. */
export interface CurlCollectedBody extends CurlBodyDigests {
  readonly body: Buffer;
}
