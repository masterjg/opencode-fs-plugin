import type { CurlRedirectPolicy } from './curl-redirect-policy.js';
import type { CurlRedirectRequest } from './curl-redirect-request.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const GET_METHOD = 'GET';
const HEAD_METHOD = 'HEAD';
const HTTP_FOUND = 302;
const HTTP_MOVED_PERMANENTLY = 301;
const HTTP_PROTOCOL = 'http:';
const HTTP_REDIRECT_MAX = 400;
const HTTP_REDIRECT_MIN = 300;
const HTTPS_PROTOCOL = 'https:';
const POST_METHOD = 'POST';
const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set([
  'accept',
  'accept-language',
  'cache-control',
  'pragma',
  'range',
  'user-agent',
]);

/** URL parsing, redirect header policy, and status rewriting for curl. */
export class CurlRedirectResolver implements CurlRedirectPolicy {
  private readonly found: number = HTTP_FOUND;

  private readonly getMethod: string = GET_METHOD;

  private readonly headMethod: string = HEAD_METHOD;

  private readonly httpProtocol: string = HTTP_PROTOCOL;

  private readonly httpsProtocol: string = HTTPS_PROTOCOL;

  private readonly moved: number = HTTP_MOVED_PERMANENTLY;

  private readonly postMethod: string = POST_METHOD;

  private readonly redirectMax: number = HTTP_REDIRECT_MAX;

  private readonly redirectMin: number = HTTP_REDIRECT_MIN;

  private readonly safeHeaders: ReadonlySet<string> = SAFE_CROSS_ORIGIN_HEADERS;

  private readonly schemes: ReadonlySet<string> = new Set([
    HTTP_PROTOCOL,
    HTTPS_PROTOCOL,
  ]);

  private readonly zero: number = ZERO;

  public headersForRedirect(request: Ro<CurlRedirectRequest>): Record<string, string> {
    const {
      from,
      hasBody,
      headers,
      method,
      to,
    } = request;
    if (from.origin !== to.origin) {
      this.assertCrossOrigin(
        from,
        to,
        method,
        hasBody,
        headers,
      );
    }
    return { ...headers };
  }

  public nextRedirectUrl(location: string, current: Ro<URL>, errors: Ro<FsErrorMapper>): URL {
    const next: URL | null = URL.parse(location, current.href);
    if (next === null) {
      throw errors.map(new TypeError(`Invalid URL: ${location}`));
    }
    return this.parseUrl(next.toString());
  }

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

  private assertCrossOrigin(
    from: Ro<URL>,
    to: Ro<URL>,
    method: string,
    hasBody: boolean,
    headers: Readonly<Record<string, string>>,
  ): void {
    const refusal: string | undefined = this.crossOriginRefusal(
      from,
      to,
      method,
      hasBody,
    );
    if (typeof refusal !== 'undefined') {
      throw new FsError(refusal, 'unsupported');
    }
    const unsafe: string[] = Object.keys(headers).filter(
      (name: string): boolean => !this.safeHeaders.has(name.toLowerCase()),
    );
    if (unsafe.length > this.zero) {
      throw new FsError(`Refusing a cross-origin redirect with caller headers: ${unsafe.join(', ')}.`, 'unsupported');
    }
  }

  private credentialRefusal(to: Ro<URL>): string | undefined {
    if (to.username.length > this.zero || to.password.length > this.zero) {
      return 'Refusing a cross-origin redirect to a URL with embedded credentials: '
        + `"${to.origin}".`;
    }
    return NO_VALUE;
  }

  private crossOriginRefusal(
    from: Ro<URL>,
    to: Ro<URL>,
    method: string,
    hasBody: boolean,
  ): string | undefined {
    const downgrade: string | undefined = this.downgradeRefusal(from, to);
    if (typeof downgrade !== 'undefined') {
      return downgrade;
    }
    const credentials: string | undefined = this.credentialRefusal(to);
    if (typeof credentials !== 'undefined') {
      return credentials;
    }
    if (hasBody) {
      return `Refusing a cross-origin redirect that would resend a request body to "${to.origin}".`;
    }
    return this.methodRefusal(method, to);
  }

  private downgradeRefusal(from: Ro<URL>, to: Ro<URL>): string | undefined {
    if (from.protocol === this.httpsProtocol && to.protocol === this.httpProtocol) {
      return `Refusing an HTTPS to HTTP redirect to "${String(to)}".`;
    }
    return NO_VALUE;
  }

  private methodRefusal(method: string, to: Ro<URL>): string | undefined {
    if (method !== this.getMethod && method !== this.headMethod) {
      return `Refusing a cross-origin redirect for a ${method} request to "${to.origin}".`;
    }
    return NO_VALUE;
  }
}
