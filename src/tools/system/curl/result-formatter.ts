import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';
import type { Method as CurlMethod } from '@/tools/system/curl/method.js';
import type { Metadata as CurlResponseMetadata } from '@/tools/system/curl/response/metadata.js';
import type { Ro } from '@/core/readonly/ro.js';

const BYTES_FIELD = 'bytes';

const HEADERS_FIELD = 'headers';

const NEWLINE = '\n';

/** Builds curl response metadata and downloaded-file result text. */
export class ResultFormatter {
  private readonly bytesField: typeof BYTES_FIELD = BYTES_FIELD;

  private readonly headersField: typeof HEADERS_FIELD = HEADERS_FIELD;

  private readonly newline: string = NEWLINE;

  public downloaded(output: string, bytes: number): string {
    return `Downloaded ${String(bytes)} bytes to ${output}${this.newline}`;
  }

  public metadata(
    metadata: Ro<CurlResponseMetadata>,
    digests: Ro<CurlBodyDigests>,
    bytes: number,
  ): Readonly<Record<string, unknown>> {
    return {
      ...metadata,
      [this.bytesField]: bytes,
      checksum: digests.checksum,
      sha256: digests.sha256,
    };
  }

  public response(
    response: Ro<Response>,
    finalUrl: string,
    method: CurlMethod,
    output: string | null,
  ): CurlResponseMetadata {
    return {
      [this.headersField]: Object.fromEntries(response.headers.entries()),
      method,
      output,
      status: response.status,
      statusText: response.statusText,
      url: finalUrl,
    };
  }
}
