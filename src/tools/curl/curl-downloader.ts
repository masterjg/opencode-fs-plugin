import type { CurlDownloaded } from './curl-downloaded.js';
import type { CurlDownloadRequest } from './curl-download-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Downloads a response body atomically to a target file. */
export interface CurlDownloader {
  readonly download: (request: Ro<CurlDownloadRequest>) => Promise<CurlDownloaded>;
}
