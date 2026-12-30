import type { Checksum as CurlChecksum } from '@/tools/system/curl/checksum/checksum.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';

/**
 * Settings for hashing and bounding a response body stream.
 */
export interface ReadRequest {
  readonly checksum: CurlChecksum | undefined;
  readonly errors: FsErrorMapper;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
