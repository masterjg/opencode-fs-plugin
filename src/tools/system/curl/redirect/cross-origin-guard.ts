import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Request as CurlRedirectRequest } from '@/tools/system/curl/redirect/request.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

const GET_METHOD = 'GET';

const HEAD_METHOD = 'HEAD';

const HTTP_PROTOCOL = 'http:';

const HTTPS_PROTOCOL = 'https:';

const SAFE_CROSS_ORIGIN_HEADERS: ReadonlySet<string> = new Set([
  'accept',
  'accept-language',
  'cache-control',
  'pragma',
  'range',
  'user-agent',
]);

/**
 * Enforces cross-origin redirect safety policy.
 */
export class CrossOriginGuard {
  private readonly getMethod: string = GET_METHOD;

  private readonly headMethod: string = HEAD_METHOD;

  private readonly httpProtocol: string = HTTP_PROTOCOL;

  private readonly httpsProtocol: string = HTTPS_PROTOCOL;

  private readonly safeHeaders: ReadonlySet<string> = SAFE_CROSS_ORIGIN_HEADERS;

  /**
   * Handles the credential refusal operation.
   *
   * @param to The to input.
   * @returns The resulting value.
   */
  private static credentialRefusal(to: Ro<URL>): string | undefined {
    if (to.username.length > CollectionSizes.empty || to.password.length > CollectionSizes.empty) {
      return 'Refusing a cross-origin redirect to a URL with embedded credentials: '
        + `"${to.origin}".`;
    }
    return NO_VALUE;
  }

  /**
   * Asserts that a cross-origin redirect request is allowed.
   *
   * @param request The request input.
   */
  public assert(request: Ro<CurlRedirectRequest>): void {
    const {
      from,
      hasBody,
      headers,
      method,
      to,
    } = request;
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
    if (unsafe.length > CollectionSizes.empty) {
      throw new FsError(`Refusing a cross-origin redirect with caller headers: ${unsafe.join(', ')}.`, 'unsupported');
    }
  }

  /**
   * Handles the cross origin refusal operation.
   *
   * @param from The from input.
   * @param to The to input.
   * @param method The method input.
   * @param hasBody The has body input.
   * @returns The resulting value.
   */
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
    const credentials: string | undefined = CrossOriginGuard.credentialRefusal(to);
    if (typeof credentials !== 'undefined') {
      return credentials;
    }
    if (hasBody) {
      return `Refusing a cross-origin redirect that would resend a request body to "${to.origin}".`;
    }
    return this.methodRefusal(method, to);
  }

  /**
   * Handles the downgrade refusal operation.
   *
   * @param from The from input.
   * @param to The to input.
   * @returns The resulting value.
   */
  private downgradeRefusal(from: Ro<URL>, to: Ro<URL>): string | undefined {
    if (from.protocol === this.httpsProtocol && to.protocol === this.httpProtocol) {
      return `Refusing an HTTPS to HTTP redirect to "${String(to)}".`;
    }
    return NO_VALUE;
  }

  /**
   * Handles the method refusal operation.
   *
   * @param method The method input.
   * @param to The to input.
   * @returns The resulting value.
   */
  private methodRefusal(method: string, to: Ro<URL>): string | undefined {
    if (method !== this.getMethod && method !== this.headMethod) {
      return `Refusing a cross-origin redirect for a ${method} request to "${to.origin}".`;
    }
    return NO_VALUE;
  }
}
