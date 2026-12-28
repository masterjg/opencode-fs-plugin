import type { CurlChecksum } from './curl-checksum.js';
import type { CurlErrorMapper } from './curl-error-mapper.js';

/** Settings for hashing and bounding a response body stream. */
export interface CurlBodyReadRequest {
  readonly checksum: CurlChecksum | undefined;
  readonly errors: CurlErrorMapper;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
