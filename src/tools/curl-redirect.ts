import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
import { SAFE_CROSS_ORIGIN_HEADERS } from './curl-types.js';
import { ZERO } from '../core/numbers.js';

const isDowngrade = (from: Ro<URL>, to: Ro<URL>): boolean => from.protocol === 'https:'
  && to.protocol === 'http:';
const hasCredentials = (to: Ro<URL>): boolean => to.username.length > ZERO || to.password.length > ZERO;
const crossOriginRefusal = (from: Ro<URL>, to: Ro<URL>, method: string, hasBody: boolean): string | undefined => {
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
export const headersForRedirect = (
  headers: Ro<Record<string, string>>,
  from: Ro<URL>,
  to: Ro<URL>,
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
