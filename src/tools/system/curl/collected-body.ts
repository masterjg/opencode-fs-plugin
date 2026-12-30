import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';

/**
 * Fully buffered response body with verified digests.
 */
export interface CollectedBody extends CurlBodyDigests {
  readonly body: Buffer;
}
