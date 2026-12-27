import type { CurlBodyDigests } from './curl-result.js';

/** Response chunk stream with progressive byte count and final digests. */
export interface CurlDigestingStream {
  readonly bytes: () => number;
  readonly digests: () => CurlBodyDigests;
  readonly stream: AsyncIterable<Buffer>;
}
