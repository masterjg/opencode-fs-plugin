import type { CurlBodyDigests } from './curl-body-digests.js';

/** Fully buffered response body with verified digests. */
export interface CurlCollectedBody extends CurlBodyDigests {
  readonly body: Buffer;
}
