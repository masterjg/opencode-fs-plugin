import type { Buf } from '@/core/support/readonly/buf.js';
import type { CurlBodyDigests } from './curl-result.js';

/** Incrementally hashes response chunks and reports final digests. */
export interface CurlBodyDigester {
  readonly digests: () => CurlBodyDigests;
  readonly update: (chunk: Buf) => void;
}
