import { expect, it } from 'vitest';
import { AbortErrorMapper as CurlAbortErrorMapper } from '@/tools/system/curl/transfer/abort-error-mapper.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { Resolver as CurlRedirectResolver } from '@/tools/system/curl/redirect/resolver.js';
import { NO_VALUE } from '@/core/support/no-value.js';

const HTTP_OK = 200;
const HTTP_MOVED = 301;
const HTTP_FOUND = 302;
const STATUS_303 = 303;
const NOT_FOUND = 404;
const TIMEOUT_MS = 100;
const ERRORS = new CurlAbortErrorMapper(
  new AbortController(),
  (): boolean => false,
  TIMEOUT_MS,
);
const RESOLVER = new CurlRedirectResolver();
const FROM = new URL('https://example.test/a');
const OTHER = new URL('https://other.test/b');
const AUTH_HEADERS = curlFetchSupport.headers([['Authorization', 'x']]);

interface RefusalCase {
  readonly hasBody: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: string;
  readonly pattern: RegExp;
  readonly target: string;
}

const REFUSALS: readonly RefusalCase[] = [
  {
    hasBody: false,
    headers: {},
    method: 'GET',
    pattern: /HTTPS to HTTP/u,
    target: 'http://other.test/b',
  },
  {
    hasBody: false,
    headers: {},
    method: 'GET',
    pattern: /embedded credentials/u,
    target: 'https://user:pass@other.test/',
  },
  {
    hasBody: false,
    headers: {},
    method: 'GET',
    pattern: /embedded credentials/u,
    target: 'https://user@other.test/',
  },
  {
    hasBody: false,
    headers: {},
    method: 'GET',
    pattern: /embedded credentials/u,
    target: 'https://:pass@other.test/',
  },
  {
    hasBody: true,
    headers: {},
    method: 'GET',
    pattern: /resend a request body/u,
    target: 'https://other.test/b',
  },
  {
    hasBody: false,
    headers: {},
    method: 'POST',
    pattern: /POST request/u,
    target: 'https://other.test/b',
  },
  {
    hasBody: false,
    headers: AUTH_HEADERS,
    method: 'GET',
    pattern: /caller headers: Authorization/u,
    target: 'https://other.test/b',
  },
];

it('parses HTTP(S) URLs and detects redirect locations', (): void => {
  expect(RESOLVER.parseUrl('https://example.test/a').origin).toBe('https://example.test');
  expect(RESOLVER.parseUrl('http://example.test/b').protocol).toBe('http:');
  expect(() => RESOLVER.parseUrl('not a url')).toThrow('Invalid URL');
  expect(() => RESOLVER.parseUrl('ftp://example.test/file')).toThrow('Unsupported URL scheme');
  expect(RESOLVER.redirectLocation(new Response(null, { status: HTTP_OK }))).toBeNull();
  expect(RESOLVER.redirectLocation(new Response(null, { status: HTTP_FOUND }))).toBeNull();
  const headers = curlFetchSupport.headers([['location', '/next']]);
  expect(RESOLVER.redirectLocation(new Response(null, { headers, status: NOT_FOUND }))).toBeNull();
  expect(RESOLVER.redirectLocation(new Response(null, { headers, status: HTTP_FOUND }))).toBe('/next');
});

it('resolves relative redirect URLs and rejects bad locations', (): void => {
  const current = new URL('https://example.test/a/b');
  expect(RESOLVER.nextRedirectUrl(
    '/next',
    current,
    ERRORS,
  ).toString())
    .toBe('https://example.test/next');
  expect(() => RESOLVER.nextRedirectUrl(
    'http://[bad',
    current,
    ERRORS,
  ))
    .toThrow(/HTTP request failed: Invalid URL/u);
  expect(() => RESOLVER.nextRedirectUrl(
    'ftp://example.test/x',
    current,
    ERRORS,
  ))
    .toThrow('Unsupported URL scheme');
});

it('rewrites POST redirects after 301 and 302 statuses', (): void => {
  expect(RESOLVER.rewriteAfterPolicy(
    HTTP_MOVED,
    'POST',
    'body',
  ))
    .toEqual({ body: NO_VALUE, method: 'GET' });
  expect(RESOLVER.rewriteAfterPolicy(
    HTTP_FOUND,
    'POST',
    'body',
  ))
    .toEqual({ body: NO_VALUE, method: 'GET' });
});

it('keeps other redirect methods and statuses unchanged', (): void => {
  expect(RESOLVER.rewriteAfterPolicy(
    STATUS_303,
    'POST',
    'body',
  ))
    .toEqual({ body: 'body', method: 'POST' });
  expect(RESOLVER.rewriteAfterPolicy(
    HTTP_MOVED,
    'GET',
    'body',
  ))
    .toEqual({ body: 'body', method: 'GET' });
  expect(RESOLVER.rewriteAfterPolicy(
    HTTP_FOUND,
    'PUT',
    'body',
  ))
    .toEqual({ body: 'body', method: 'PUT' });
});

it('allows same-origin headers and safe cross-origin headers', (): void => {
  const headers = curlFetchSupport.headers([['Accept', '*/*'], ['X-Test', '1']]);
  const same = new URL('https://example.test/b');
  expect(RESOLVER.headersForRedirect({
    from: FROM,
    hasBody: true,
    headers,
    method: 'POST',
    to: same,
  })).toEqual(headers);
  const safe = curlFetchSupport.headers([['accept', '*/*'], ['user-agent', 'test']]);
  const httpFrom = new URL('http://example.test/a');
  const other = new URL('http://other.test/b');
  expect(RESOLVER.headersForRedirect({
    from: httpFrom,
    hasBody: false,
    headers: safe,
    method: 'GET',
    to: other,
  })).toEqual(safe);
  expect(RESOLVER.headersForRedirect({
    from: FROM,
    hasBody: false,
    headers: {},
    method: 'HEAD',
    to: OTHER,
  })).toEqual({});
});

it('refuses unsafe cross-origin redirect targets and headers', (): void => {
  for (const entry of REFUSALS) {
    expect(() => RESOLVER.headersForRedirect({
      from: FROM,
      hasBody: entry.hasBody,
      headers: entry.headers,
      method: entry.method,
      to: new URL(entry.target),
    })).toThrow(entry.pattern);
  }
});
