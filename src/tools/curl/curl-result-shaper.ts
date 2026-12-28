import type { CurlBodyDigests } from './curl-body-digests.js';
import type { CurlMethod } from './curl-method.js';
import type { CurlResponseMetadata } from './curl-response-metadata.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds curl response metadata and download result text. */
export interface CurlResultShaper {
  readonly downloaded: (output: string, bytes: number) => string;
  readonly metadata: (
    metadata: Ro<CurlResponseMetadata>,
    digests: Ro<CurlBodyDigests>,
    bytes: number,
  ) => Readonly<Record<string, unknown>>;
  readonly response: (
    response: Ro<Response>,
    finalUrl: string,
    method: CurlMethod,
    output: string | null,
  ) => CurlResponseMetadata;
}
