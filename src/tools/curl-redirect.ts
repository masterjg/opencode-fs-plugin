import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { SAFE_CROSS_ORIGIN_HEADERS } from './curl-types.js';
import { ZERO } from '../core/numbers.js';

/** @param from - @param to - @returns */
const isDowngrade = (from: DeepReadonly<URL>, to: DeepReadonly<URL>): boolean => from.protocol === 'https:'
  && to.protocol === 'http:';

/** @param to - @returns */
const hasCredentials = (to: DeepReadonly<URL>): boolean => to.username.length > ZERO || to.password.length > ZERO;

/**
 * Returns the first cross-origin refusal: downgrade, credentials, body, method.
 *
 * @param from -
 * @param to -
 * @param method -
 * @param hasBody -
 * @returns
 */
const crossOriginRefusal = (
  from: DeepReadonly<URL>,
  to: DeepReadonly<URL>,
  method: string,
  hasBody: boolean,
): string | undefined => {
  if (isDowngrade(from, to)) {
    return `Refusing an HTTPS to HTTP redirect to "${String(to)}".`;
  }
  if (hasCredentials(to)) {
    return `Refusing a cross-origin redirect to a URL with embedded credentials: "${to.origin}".`;
  }
  if (hasBody) {
    return `Refusing a cross-origin redirect that would resend a request body to "${to.origin}".`;
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return `Refusing a cross-origin redirect for a ${method} request to "${to.origin}".`;
  }
  return NO_VALUE;
};

/**
 * Same-origin hops keep the request headers. A cross-origin hop is fail-closed:
 * only a bodyless GET/HEAD with caller headers from the safe set is allowed,
 * and an HTTPS to HTTP downgrade is always refused.
 *
 * @param headers -
 * @param from -
 * @param to -
 * @param method -
 * @param hasBody -
 * @returns
 */
export const headersForRedirect = (
  headers: DeepReadonly<Record<string, string>>,
  from: DeepReadonly<URL>,
  to: DeepReadonly<URL>,
  method: string,
  hasBody: boolean,
): Record<string, string> => {
  if (from.origin === to.origin) {
    return headers;
  }
  const refusal: string | undefined = crossOriginRefusal(
    from,
    to,
    method,
    hasBody,
  );
  if (typeof refusal !== 'undefined') {
    throw new FsError(refusal, 'unsupported');
  }
  const unsafe: string[] = Object.keys(headers).filter(
    (name: string): boolean => !SAFE_CROSS_ORIGIN_HEADERS.has(name.toLowerCase()),
  );
  if (unsafe.length > ZERO) {
    throw new FsError(`Refusing a cross-origin redirect with caller headers: ${unsafe.join(', ')}.`, 'unsupported');
  }
  return headers;
};
