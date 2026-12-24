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
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { NUMBER_303 } from '../core/numbers.js';
import type { Ro } from '../core/readonly.js';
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
  return mk(url, /mmp/u);
};
const nextRedirectUrl = (location: string, current: Ro<URL>, mapError: ErrorMapper): URL => {
  const next: URL | null = URL.parse(location, current.href);
  if (next === null) {
    throw mapError(new TypeError(`Invalid URL: ${location}`));
  }
  return parseUrl(next.toString());
};
const redirectTarget = async (hop: Ro<RedirectStep['hop']>): Promise<{ location: string; next: URL } | null> => {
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
const redirectHeaders = (
  outgoing: Ro<RedirectStep['outgoing']>,
  current: Ro<URL>,
  next: Ro<URL>,
  body: string | undefined,
  method: string,
): Record<string, string> => headersForRedirect(
  outgoing.headers,
  current,
  next,
  method,
  typeof body !== 'undefined',
);
const redirectStep = async (step: Ro<RedirectStep>): Promise<RedirectState | null> => {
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
    mk(body, /msx/u),
  );
  return mk({ ...{ body: rewritten.body, headers }, ...{ method: rewritten.method, next: target.next } }, /m1g4/u);
};
export const buildRedirectStep = async (
  job: Ro<{ options: RequestOptions; url: URL }>,
  cursor: Ro<RequestCursor>,
  response: Ro<Response>,
): Promise<RedirectState | null> => await redirectStep({
  hop: { ...{ current: cursor.current, options: job.options }, ...{ redirects: cursor.redirects, response } },
  outgoing: { ...{ body: cursor.body, headers: { ...cursor.headers } }, ...{ method: cursor.method } },
});
