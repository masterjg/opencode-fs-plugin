import {
  type ErrorMapper,
  type Input,
  type Metadata,
  type Method,
  PermissionDenied,
  type PreparedRequest,
  type RequestOptions,
} from './curl-types.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  NUMBER_300,
  NUMBER_301,
  NUMBER_302,
  NUMBER_400,
  TEN,
} from '../core/numbers.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
export * from './curl-request-exports-0.js';
const hasRequestBody = (input: Ro<Input>): boolean => typeof input.body !== 'undefined'
  || typeof input.json !== 'undefined';
const assertMethodAcceptsBody = (method: Method, hasBody: boolean): void => {
  if (hasBody && (method === 'GET' || method === 'HEAD')) {
    throw new FsError(`${method} does not accept a request body.`, 'invalid');
  }
};
const requestMethod = (input: Ro<Input>): Method => {
  if (typeof input.body !== 'undefined' && typeof input.json !== 'undefined') {
    throw mk(new FsError('body and json are mutually exclusive.', 'invalid'), /m1/u);
  }
  const method: Method = input.method ?? 'GET';
  assertMethodAcceptsBody(method, hasRequestBody(input));
  return method;
};
export const prepareRequest = (input: Ro<Input>): PreparedRequest => {
  const method: Method = requestMethod(input);
  const headers: Record<string, string> = { ...input.headers };
  if (typeof input.json === 'undefined') {
    return { ...{ body: input.body, headers }, ...{ method } };
  }
  const body: string = JSON.stringify(input.json);
  const hasContentType: boolean = Object.keys(headers).some(
    (key: string): boolean => key.toLowerCase() === 'content-type',
  );
  if (!hasContentType) {
    headers['content-type'] = 'application/json';
  }
  return { ...{ body, headers }, ...{ method } };
};
export type ErrorMapperConfig = { readonly controller: AbortController; readonly isTimedOut: () => boolean }
  & { readonly timeoutMs: number };
export const errorMapper = (config: Ro<ErrorMapperConfig>): ErrorMapper => (error: unknown): FsError => {
  if (error instanceof PermissionDenied) {
    throw error.original;
  }
  if (error instanceof FsError) {
    return error;
  }
  if (config.controller.signal.aborted) {
    const message: string = config.isTimedOut()
      ? `HTTP request timed out after ${String(config.timeoutMs)} ms.`
      : 'HTTP request aborted.';
    return new FsError(message, 'interrupted');
  }
  return new FsError(`HTTP request failed: ${errorMessage(error)}`, 'io');
};
export const responseMetadata = (
  response: Ro<Response>,
  finalUrl: string,
  method: Method,
  output: string | null,
): Metadata => {
  const headers: Record<string, string> = Object.fromEntries(response.headers.entries());
  return {
    ...{ headers, method },
    ...{ output, status: response.status },
    ...{ statusText: response.statusText, url: finalUrl },
  };
};
export type RequestSetup = { readonly body: string | undefined; readonly controller: AbortController }
  & { readonly headers: Record<string, string>; readonly input: Input }
  & { readonly mapError: ErrorMapper; readonly method: Method };
export const requestOptions = ({
  input,
  method,
  headers,
  body,
  controller,
  mapError,
}: Ro<RequestSetup>): RequestOptions => ({
  headers,
  method,
  ...typeof body === 'undefined' ? {} : { body },
  followRedirects: input.followRedirects ?? true,
  mapError,
  maxRedirects: input.maxRedirects ?? TEN,
  signal: controller.signal,
});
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
export const redirectLocation = (response: Ro<Response>): string | null => {
  const location: string | null = response.headers.get('location');
  if (response.status < NUMBER_300 || response.status >= NUMBER_400 || location === null) {
    return null;
  }
  return location;
};
