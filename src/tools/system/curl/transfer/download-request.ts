import type { Checksum as CurlChecksum } from '@/tools/system/curl/checksum/checksum.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';

/**
 * Settings for streaming a response body to a target file.
 */
export interface DownloadRequest {
  readonly checksum: CurlChecksum | undefined;
  readonly errors: FsErrorMapper;
  readonly full: string;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
