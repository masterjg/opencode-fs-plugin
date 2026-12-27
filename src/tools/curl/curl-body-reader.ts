import type { CurlBodyReadRequest } from './curl-body-read-request.js';
import type { CurlCollectedBody } from './curl-collected-body.js';
import type { CurlDigestingStream } from './curl-digesting-stream.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Collects or streams-and-hashes a response body with size limits. */
export interface CurlBodyReader {
  readonly collect: (request: Ro<CurlBodyReadRequest>) => Promise<CurlCollectedBody>;
  readonly digestStream: (request: Ro<CurlBodyReadRequest>) => CurlDigestingStream;
}
