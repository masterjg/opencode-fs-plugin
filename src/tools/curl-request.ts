import {
  type ErrorMapper,
  type Input,
  type Metadata,
  type Method,
  PermissionDenied,
  type PreparedRequest,
  type RequestOptions,
  SAFE_CROSS_ORIGIN_HEADERS,
} from './curl-types.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  NUMBER_300,
  NUMBER_301,
  NUMBER_302,
  NUMBER_400,
  TEN,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';

/** @param from - @param to - @returns */
const isDowngrade = (from: DeepReadonly<URL>, to: DeepReadonly<URL>): boolean =>
  from.protocol === 'https:' && to.protocol === 'http:';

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

/** @param input - @returns */
const hasRequestBody = (input: DeepReadonly<Input>): boolean =>
  typeof input.body !== 'undefined' || typeof input.json !== 'undefined';

/** @param method - @param hasBody - */
const assertMethodAcceptsBody = (method: Method, hasBody: boolean): void => {
  if (hasBody && (method === 'GET' || method === 'HEAD')) {
    throw new FsError(`${method} does not accept a request body.`, 'invalid');
  }
};

/**
 * Resolves the method and rejects a body on a bodyless method.
 *
 * @param input -
 * @returns
 */
const requestMethod = (input: DeepReadonly<Input>): Method => {
  if (typeof input.body !== 'undefined' && typeof input.json !== 'undefined') {
    throw new FsError('body and json are mutually exclusive.', 'invalid');
  }
  const method: Method = input.method ?? 'GET';
  assertMethodAcceptsBody(method, hasRequestBody(input));
  return method;
};

/**
 * Resolves the method, headers and body. `body` and `json` are exclusive, GET
 * and HEAD reject a body, and a JSON body declares its own content type.
 *
 * @param input -
 * @returns
 */
export const prepareRequest = (input: DeepReadonly<Input>): PreparedRequest => {
  const method: Method = requestMethod(input);
  const headers: Record<string, string> = { ...input.headers };
  if (typeof input.json === 'undefined') {
    return {
      body: input.body,
      headers,
      method,
    };
  }
  const body: string = JSON.stringify(input.json);
  const hasContentType: boolean = Object.keys(headers).some(
    (key: string): boolean => key.toLowerCase() === 'content-type',
  );
  if (!hasContentType) {
    headers['content-type'] = 'application/json';
  }
  return {
    body,
    headers,
    method,
  };
};

/** One timeout-aware error mapper configuration. */
export interface ErrorMapperConfig {
  readonly controller: AbortController;
  readonly isTimedOut: () => boolean;
  readonly timeoutMs: number;
}

/**
 * Maps transport, timeout and permission failures to the tool error. A
 * permission denial is rethrown unchanged so the host propagates it.
 *
 * @param config -
 * @returns
 */
export const errorMapper
  = (config: DeepReadonly<ErrorMapperConfig>): ErrorMapper =>
    (error: unknown): FsError => {
      if (error instanceof PermissionDenied) {
        throw error.original;
      }
      if (error instanceof FsError) {
        return error;
      }
      if (config.controller.signal.aborted) {
        return new FsError(
          config.isTimedOut() ? `HTTP request timed out after ${String(config.timeoutMs)} ms.` : 'HTTP request aborted.',
          'interrupted',
        );
      }
      return new FsError(`HTTP request failed: ${errorMessage(error)}`, 'io');
    };

/** @param response - @param finalUrl - @param method - @param output - @returns */
export const responseMetadata = (
  response: DeepReadonly<Response>,
  finalUrl: string,
  method: Method,
  output: string | null,
): Metadata => {
  const headers: Record<string, string> = Object.fromEntries(response.headers.entries());
  return {
    headers,
    method,
    output,
    status: response.status,
    statusText: response.statusText,
    url: finalUrl,
  };
};

/** One prepared request and its abort/error state. */
export interface RequestSetup {
  readonly body: string | undefined;
  readonly controller: AbortController;
  readonly headers: Record<string, string>;
  readonly input: Input;
  readonly mapError: ErrorMapper;
  readonly method: Method;
}

/** @param setup - @returns */
export const requestOptions = ({
  input,
  method,
  headers,
  body,
  controller,
  mapError,
}: DeepReadonly<RequestSetup>): RequestOptions => ({
  headers,
  method,
  ...typeof body === 'undefined' ? {} : { body },
  followRedirects: input.followRedirects ?? true,
  mapError,
  maxRedirects: input.maxRedirects ?? TEN,
  signal: controller.signal,
});

/** The current hop and request state considered by one redirect decision. */
export interface RedirectStep {
  readonly hop: {
    current: URL;
    options: RequestOptions;
    redirects: number;
    response: Response;
  };
  readonly outgoing: {
    body: string | undefined;
    headers: Record<string, string>;
    method: string;
  };
}

/**
 * Rewrites a POST to a bodyless GET for 301/302 after the redirect policy.
 *
 * @param status -
 * @param method -
 * @param body -
 * @returns
 */
export const rewriteAfterPolicy = (
  status: number,
  method: string,
  body: string | undefined,
): { body: string | undefined; method: string } => {
  if ((status === NUMBER_301 || status === NUMBER_302) && method === 'POST') {
    return { body: NO_VALUE, method: 'GET' };
  }
  return { body, method };
};

/** @param response - @returns */
export const redirectLocation = (response: DeepReadonly<Response>): string | null => {
  const location: string | null = response.headers.get('location');
  if (response.status < NUMBER_300 || response.status >= NUMBER_400 || location === null) {
    return null;
  }
  return location;
};
