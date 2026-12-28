import type { CurlChecksum } from './curl-checksum.js';
import type { CurlErrorMapper } from './curl-error-mapper.js';

/** Settings for streaming a response body to a target file. */
export interface CurlDownloadRequest {
  readonly checksum: CurlChecksum | undefined;
  readonly errors: CurlErrorMapper;
  readonly full: string;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
