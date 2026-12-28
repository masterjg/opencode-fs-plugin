import type { CurlHttpResult } from './curl-http-result.js';
import type { CurlInput } from './curl-input.js';
import type { CurlStatusValidator } from './curl-status-validator.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HTTP_REDIRECT_MAX = 400;
const HTTP_REDIRECT_MIN = 300;
const SNIPPET_BYTES = 4096;

/** Rejects non-success HTTP statuses with a bounded body snippet. */
export class CurlHttpStatusChecker implements CurlStatusValidator {
  private readonly redirectMax: number = HTTP_REDIRECT_MAX;

  private readonly redirectMin: number = HTTP_REDIRECT_MIN;

  private readonly snippetBytes: number = SNIPPET_BYTES;

  public async validate(
    result: Ro<CurlHttpResult>,
    input: Ro<CurlInput>,
    errors: Ro<FsErrorMapper>,
  ): Promise<void> {
    const response: Ro<Response> = result.response;
    if (
      response.ok
      || this.manualRedirect(input, response.status)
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
    const message: string = snippet.length > ZERO ? `${base}: ${snippet}` : base;
    throw new FsError(message, 'io');
  }

  private manualRedirect(input: Ro<CurlInput>, status: number): boolean {
    const follows: boolean = input.followRedirects ?? true;
    const isRedirect: boolean = status >= this.redirectMin && status < this.redirectMax;
    return !follows && isRedirect;
  }

  private async readSnippet(response: Ro<Response>, errors: Ro<FsErrorMapper>): Promise<string> {
    const body: Ro<AsyncIterable<Uint8Array>> | null = response.body;
    if (body === null) {
      return '';
    }
    return await this.snippetFrom(body, errors);
  }

  private async snippetFrom(
    body: Ro<AsyncIterable<Uint8Array>>,
    errors: Ro<FsErrorMapper>,
  ): Promise<string> {
    const chunks: Buffer[] = [];
    let total: number = ZERO;
    try {
      for await (const chunk of body) {
        const data: Buffer = Buffer.from(chunk);
        chunks.push(data);
        total += data.length;
        if (total >= this.snippetBytes) {
          break;
        }
      }
    } catch (error: unknown) {
      throw errors.map(error);
    }
    return Buffer.concat(chunks).subarray(ZERO, this.snippetBytes)
      .toString('utf8')
      .trim();
  }
}
