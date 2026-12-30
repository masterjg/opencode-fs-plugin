import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';
import type { Method as CurlMethod } from '@/tools/system/curl/method.js';
import type { Metadata as CurlResponseMetadata } from '@/tools/system/curl/response/metadata.js';
import type { Ro } from '@/core/readonly/ro.js';

const BYTES_FIELD = 'bytes';

const HEADERS_FIELD = 'headers';

const NEWLINE = '\n';

/**
 * Builds curl response metadata and downloaded-file result text.
 */
export class ResultFormatter {
  private readonly bytesField: typeof BYTES_FIELD = BYTES_FIELD;

  private readonly headersField: typeof HEADERS_FIELD = HEADERS_FIELD;

  private readonly newline: string = NEWLINE;

  /**
   * Handles the downloaded operation.
   *
   * @param output The output input.
   * @param bytes The bytes input.
   * @returns The resulting value.
   */
  public downloaded(output: string, bytes: number): string {
    return `Downloaded ${String(bytes)} bytes to ${output}${this.newline}`;
  }

  /**
   * Handles the metadata operation.
   *
   * @param metadata The metadata input.
   * @param digests The digests input.
   * @param bytes The bytes input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the response operation.
   *
   * @param response The response input.
   * @param finalUrl The final url input.
   * @param method The method input.
   * @param output The output input.
   * @returns The resulting value.
   */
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
