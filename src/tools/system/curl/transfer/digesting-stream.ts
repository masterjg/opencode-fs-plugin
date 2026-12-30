import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';

/**
 * Response chunk stream with progressive byte count and final digests.
 */
export interface DigestingStream {
  readonly bytes: () => number;
  readonly digests: () => CurlBodyDigests;
  readonly stream: AsyncIterable<Buffer>;
}
