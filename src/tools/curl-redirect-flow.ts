import type {
  ErrorMapper,
  RedirectState,
  RequestCursor,
  RequestOptions,
} from './curl-types.js';
import {
  headersForRedirect,
  redirectLocation,
  type RedirectStep,
  rewriteAfterPolicy,
} from './curl-request.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { NUMBER_303 } from '../core/numbers.js';

/**
 * Parses an HTTP(S) URL.
 *
 * @param value - Raw URL text.
 * @returns The parsed URL.
 */
export const parseUrl = (value: string): URL => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FsError(`Invalid URL: "${value}".`, 'invalid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new FsError(`Unsupported URL scheme "${url.protocol}" (only http and https).`, 'unsupported');
  }
  return url;
};

/** @param location - @param current - @param mapError - @returns */
const nextRedirectUrl = (location: string, current: DeepReadonly<URL>, mapError: ErrorMapper): URL => {
  const next: URL | null = URL.parse(location, current.href);
  if (next === null) {
    throw mapError(new TypeError(`Invalid URL: ${location}`));
  }
  return parseUrl(next.toString());
};

/**
 * Validates a redirect target and closes the previous response body.
 *
 * @param hop - Current redirect hop.
 * @returns The target location and URL, or null when no redirect applies.
 */
const redirectTarget = async (
  hop: DeepReadonly<RedirectStep['hop']>,
): Promise<{ location: string; next: URL } | null> => {
  const location: string | null = redirectLocation(hop.response);
  if (location === null) {
    return null;
  }
  await hop.response.body?.cancel().catch((): undefined => NO_VALUE);
  if (hop.redirects >= hop.options.maxRedirects) {
    throw new FsError(`Too many redirects (max ${String(hop.options.maxRedirects)}).`, 'io');
  }
  return {
    location,
    next: nextRedirectUrl(
      location,
      hop.current,
      hop.options.mapError,
    ),
  };
};

/**
 * Builds headers for one redirect hop.
 *
 * @param outgoing - Outgoing request state.
 * @param current - Current URL.
 * @param next - Redirect target URL.
 * @param body - Current body.
 * @param method - Current method.
 * @returns Redirect headers.
 */
const redirectHeaders = (
  outgoing: DeepReadonly<RedirectStep['outgoing']>,
  current: DeepReadonly<URL>,
  next: DeepReadonly<URL>,
  body: string | undefined,
  method: string,
): Record<string, string> => headersForRedirect(
  outgoing.headers,
  current,
  next,
  method,
  typeof body !== 'undefined',
);

const redirectStep = async (step: DeepReadonly<RedirectStep>): Promise<RedirectState | null> => {
  const target: { location: string; next: URL } | null = await redirectTarget(step.hop);
  if (target === null) {
    return null;
  }
  const method: string = step.hop.response.status === NUMBER_303 ? 'GET' : step.outgoing.method;
  const body: string | undefined = step.hop.response.status === NUMBER_303 ? NO_VALUE : step.outgoing.body;
  const headers: Record<string, string> = redirectHeaders(
    step.outgoing,
    step.hop.current,
    target.next,
    body,
    method,
  );
  const rewritten: { body: string | undefined; method: string } = rewriteAfterPolicy(
    step.hop.response.status,
    method,
    body,
  );
  return {
    body: rewritten.body,
    headers,
    method: rewritten.method,
    next: target.next,
  };
};

/**
 * Applies one redirect hop to the current request state.
 *
 * @param job - Request URL and options.
 * @param cursor - Current hop state.
 * @param response - Response for this hop.
 * @returns The redirect state, or null for a final response.
 */
export const buildRedirectStep = async (
  job: DeepReadonly<{ options: RequestOptions; url: URL }>,
  cursor: DeepReadonly<RequestCursor>,
  response: DeepReadonly<Response>,
): Promise<RedirectState | null> => await redirectStep({
  hop: {
    current: cursor.current,
    options: job.options,
    redirects: cursor.redirects,
    response,
  },
  outgoing: {
    body: cursor.body,
    headers: { ...cursor.headers },
    method: cursor.method,
  },
});
