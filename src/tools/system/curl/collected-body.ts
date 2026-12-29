import type { Digests as CurlBodyDigests } from './body/digests.js';

/** Fully buffered response body with verified digests. */
export interface CollectedBody extends CurlBodyDigests {
  readonly body: Buffer;
}
