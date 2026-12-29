import type { CurlChecksum } from '../checksum/checksum.js';
import type { FsErrorMapper } from '../../../../core/execution/fs-error-mapper.js';

/** Settings for hashing and bounding a response body stream. */
export interface CurlBodyReadRequest {
  readonly checksum: CurlChecksum | undefined;
  readonly errors: FsErrorMapper;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
