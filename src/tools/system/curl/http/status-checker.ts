import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Result as CurlHttpResult } from '@/tools/system/curl/http/result.js';
import type { Input as CurlInput } from '@/tools/system/curl/input.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';
import { RedirectStatusRange } from '@/tools/system/shared/redirect-status-range.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const SNIPPET_BYTES = 4096;

/**
 * Rejects non-success HTTP statuses with a bounded body snippet.
 */
export class StatusChecker {
  private readonly snippetBytes: number = SNIPPET_BYTES;

  /**
   * Handles the manual redirect operation.
   *
   * @param input The input argument.
   * @param status The status input.
   * @returns The resulting value.
   */
  private static manualRedirect(input: Ro<CurlInput>, status: number): boolean {
    const follows: boolean = input.followRedirects ?? true;
    const isRedirect: boolean = status >= RedirectStatusRange.minimum && status < RedirectStatusRange.maximum;
    return !follows && isRedirect;
  }

  /**
   * Validates the configured value.
   *
   * @param result The result input.
   * @param input The input argument.
   * @param errors The errors input.
   */
  public async validate(
    result: Ro<CurlHttpResult>,
    input: Ro<CurlInput>,
    errors: Ro<FsErrorMapper>,
  ): Promise<void> {
    const response: Ro<Response> = result.response;
    if (
      response.ok
      || StatusChecker.manualRedirect(input, response.status)
      || !(input.failOnError ?? true)
    ) {
      return;
    }
    const snippet: string = await this.readSnippet(response, errors);
    const base: string = [
      `HTTP ${String(response.status)}`,
      response.statusText,
      `for ${result.finalUrl}`,
    ].join(' ');
    const message: string = snippet.length > CollectionSizes.empty ? `${base}: ${snippet}` : base;
    throw new FsError(message, 'io');
  }

  /**
   * Reads the snippet.
   *
   * @param response The response input.
   * @param errors The errors input.
   * @returns The resulting value.
   */
  private async readSnippet(response: Ro<Response>, errors: Ro<FsErrorMapper>): Promise<string> {
    const body: Ro<AsyncIterable<Uint8Array>> | null = response.body;
    if (body === null) {
      return '';
    }
    return await this.snippetFrom(body, errors);
  }

  /**
   * Handles the snippet from operation.
   *
   * @param body The body input.
   * @param errors The errors input.
   * @returns The resulting value.
   */
  private async snippetFrom(
    body: Ro<AsyncIterable<Uint8Array>>,
    errors: Ro<FsErrorMapper>,
  ): Promise<string> {
    const chunks: Buffer[] = [];
    let total: number = CollectionSizes.empty;
    try {
      for await (const chunk of body) {
        chunks.push(Buffer.from(chunk));
        total += chunk.byteLength;
        if (total >= this.snippetBytes) {
          break;
        }
      }
    } catch (error: unknown) {
      throw errors.map(error);
    }
    return Buffer.concat(chunks).subarray(SequenceIndexes.first, this.snippetBytes)
      .toString('utf8')
      .trim();
  }
}
