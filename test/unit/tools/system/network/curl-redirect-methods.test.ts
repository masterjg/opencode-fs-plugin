import { expect, it } from 'vitest';
import { Resolver as CurlRedirectResolver } from '@/tools/system/curl/redirect/resolver.js';

const HTTP_MOVED = 301;

const HTTP_FOUND = 302;

const STATUS_303 = 303;

const RESOLVER = new CurlRedirectResolver();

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
