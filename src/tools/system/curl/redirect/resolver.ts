import { CrossOriginGuard } from '@/tools/system/curl/redirect/cross-origin-guard.js';
import type { Request as CurlRedirectRequest } from '@/tools/system/curl/redirect/request.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';
import { NO_VALUE } from '@/core/no-value.js';
import { RedirectStatusRange } from '@/tools/system/shared/redirect-status-range.js';
import type { Ro } from '@/core/readonly/ro.js';

const GET_METHOD = 'GET';

const HTTP_FOUND = 302;

const HTTP_MOVED_PERMANENTLY = 301;

const HTTP_PROTOCOL = 'http:';

const HTTPS_PROTOCOL = 'https:';

const POST_METHOD = 'POST';

/**
 * URL parsing, redirect header policy, and status rewriting for curl.
 */
export class Resolver {
  private readonly crossOrigin: CrossOriginGuard = new CrossOriginGuard();

  private readonly found: number = HTTP_FOUND;

  private readonly getMethod: string = GET_METHOD;

  private readonly moved: number = HTTP_MOVED_PERMANENTLY;

  private readonly postMethod: string = POST_METHOD;

  private readonly redirectMax: number = RedirectStatusRange.maximum;

  private readonly redirectMin: number = RedirectStatusRange.minimum;

  private readonly schemes: ReadonlySet<string> = new Set([
    HTTP_PROTOCOL,
    HTTPS_PROTOCOL,
  ]);

  /**
   * Handles the headers for redirect operation.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public headersForRedirect(request: Ro<CurlRedirectRequest>): Record<string, string> {
    const {
      from,
      headers,
      to,
    } = request;
    if (from.origin !== to.origin) {
      this.crossOrigin.assert(request);
    }
    return { ...headers };
  }

  /**
   * Handles the next redirect url operation.
   *
   * @param location The location input.
   * @param current The current input.
   * @param errors The errors input.
   * @returns The resulting value.
   */
  public nextRedirectUrl(location: string, current: Ro<URL>, errors: Ro<FsErrorMapper>): URL {
    const next: URL | null = URL.parse(location, current.href);
    if (next === null) {
      throw errors.map(new TypeError(`Invalid URL: ${location}`));
    }
    return this.parseUrl(next.toString());
  }

  /**
   * Parses the url.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public parseUrl(value: string): URL {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new FsError(`Invalid URL: "${value}".`, 'invalid');
    }
    if (!this.schemes.has(url.protocol)) {
      throw new FsError(`Unsupported URL scheme "${url.protocol}" (only http and https).`, 'unsupported');
    }
    return url;
  }

  /**
   * Handles the redirect location operation.
   *
   * @param response The response input.
   * @returns The resulting value.
   */
  public redirectLocation(response: Ro<Response>): string | null {
    const location: string | null = response.headers.get('location');
    if (
      response.status < this.redirectMin
      || response.status >= this.redirectMax
      || location === null
    ) {
      return null;
    }
    return location;
  }

  /**
   * Handles the rewrite after policy operation.
   *
   * @param status The status input.
   * @param method The method input.
   * @param body The body input.
   * @returns The resulting value.
   */
  public rewriteAfterPolicy(
    status: number,
    method: string,
    body: string | undefined,
  ): { readonly body: string | undefined; readonly method: string } {
    if ((status === this.moved || status === this.found) && method === this.postMethod) {
      return { body: NO_VALUE, method: this.getMethod };
    }
    return { body, method };
  }
}
