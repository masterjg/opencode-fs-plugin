import * as crypto from 'node:crypto';
import { expect, it } from 'vitest';
import { AbortErrorMapper as CurlAbortErrorMapper } from '@/tools/system/curl/transfer/abort-error-mapper.js';
import { BodyHasher as CurlChecksumBodyHasher } from '@/tools/system/curl/checksum/body-hasher.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { PermissionFailure as CurlPermissionFailure } from '@/tools/system/curl/transfer/permission-failure.js';
import { RequestBuilder as CurlRequestBuilder } from '@/tools/system/curl/request-builder.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

const DATA = Buffer.from('hello world\n');
const SHA256 = crypto.createHash('sha256').update(DATA)
  .digest('hex');
const MD5 = crypto.createHash('md5').update(DATA)
  .digest('hex');
const TIMEOUT_MS = 500;

it('exposes the curl tool specification', (): void => {
  const tool = new CurlTool();
  expect(tool.name).toBe('curl');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toContain('HTTP(S)');
  expect(tool.schema).toMatchObject({ type: 'object' });
});

it('builds GET requests with copied headers', (): void => {
  const builder = new CurlRequestBuilder();
  const headers = curlFetchSupport.headers([['X-Test', 'yes']]);
  const plain = builder.prepare({ headers, url: 'http://example.test/' });
  expect(plain.method).toBe('GET');
  expect(plain.body).toBeUndefined();
  expect(plain.headers).toEqual(headers);
  expect(plain.headers).not.toBe(headers);
  const raw = builder.prepare({
    body: 'raw',
    method: 'POST',
    url: 'http://example.test/',
  });
  expect(raw).toMatchObject({ body: 'raw', method: 'POST' });
});

it('builds JSON bodies and preserves explicit content types', (): void => {
  const builder = new CurlRequestBuilder();
  const json = builder.prepare({
    json: { ok: true },
    method: 'PUT',
    url: 'http://example.test/',
  });
  expect(json.body).toBe('{"ok":true}');
  expect(json.headers).toEqual(curlFetchSupport.headers([['content-type', 'application/json']]));
  const customHeaders = curlFetchSupport.headers([['Content-Type', 'application/vnd.test+json']]);
  const custom = builder.prepare({
    headers: customHeaders,
    json: [ONE, TWO],
    method: 'POST',
    url: 'http://example.test/',
  });
  expect(custom.body).toBe('[1,2]');
  expect(custom.headers).toEqual(customHeaders);
});

it('rejects conflicting or forbidden request bodies', (): void => {
  const builder = new CurlRequestBuilder();
  expect(() => builder.prepare({
    body: 'x',
    json: {},
    url: 'http://example.test/',
  }))
    .toThrow('body and json are mutually exclusive.');
  expect(() => builder.prepare({ body: 'x', url: 'http://example.test/' }))
    .toThrow('GET does not accept a request body.');
  expect(() => builder.prepare({
    json: {},
    method: 'HEAD',
    url: 'http://example.test/',
  }))
    .toThrow('HEAD does not accept a request body.');
});

it('hashes bodies with sha256 and optional checksum algorithms', (): void => {
  const none = new CurlChecksumBodyHasher(NO_VALUE);
  none.update(Buffer.from('hello '));
  none.update(Buffer.from('world\n'));
  expect(none.digests()).toEqual({ checksum: NO_VALUE, sha256: SHA256 });
  const sha = new CurlChecksumBodyHasher({ algorithm: 'sha256', digest: SHA256 });
  sha.update(DATA);
  expect(sha.digests()).toEqual({ checksum: SHA256, sha256: SHA256 });
  const md5 = new CurlChecksumBodyHasher({ algorithm: 'md5', digest: MD5 });
  md5.update(DATA);
  expect(md5.digests()).toEqual({ checksum: MD5, sha256: SHA256 });
  const shaMismatch = new CurlChecksumBodyHasher({ algorithm: 'sha256', digest: 'deadbeef' });
  shaMismatch.update(DATA);
  expect(() => shaMismatch.digests()).toThrow(/Checksum mismatch: expected sha256:deadbeef, got sha256:/u);
  const md5Mismatch = new CurlChecksumBodyHasher({ algorithm: 'md5', digest: '0000' });
  md5Mismatch.update(DATA);
  expect(() => md5Mismatch.digests()).toThrow(/Checksum mismatch: expected md5:0000, got md5:/u);
});

it('maps curl failures by timeout and abort state', (): void => {
  const existing = new FsError('kept', 'invalid');
  const controller = new AbortController();
  const idle = new CurlAbortErrorMapper(
    controller,
    () => false,
    TIMEOUT_MS,
  );
  expect(idle.map(existing)).toBe(existing);
  expect(idle.map(new Error('boom'))).toMatchObject({
    code: 'io',
    message: 'HTTP request failed: boom',
  });
  controller.abort();
  expect(idle.map(new Error('late'))).toMatchObject({
    code: 'interrupted',
    message: 'HTTP request aborted.',
  });
  const timed = new CurlAbortErrorMapper(
    controller,
    () => true,
    TIMEOUT_MS,
  );
  expect(timed.map(new Error('late'))).toMatchObject({
    code: 'interrupted',
    message: 'HTTP request timed out after 500 ms.',
  });
});

it('uses injectable error messages and wraps permission failures', (): void => {
  const custom = new CurlAbortErrorMapper(
    new AbortController(),
    () => false,
    TIMEOUT_MS,
    new ErrnoErrorNormalizer(),
  );
  expect(custom.map('plain')).toMatchObject({ code: 'io', message: 'HTTP request failed: plain' });
  const original = new Error('denied');
  const failure = new CurlPermissionFailure(original);
  expect(failure).toBeInstanceOf(Error);
  expect(failure.name).toBe('PermissionFailure');
  expect(failure.message).toBe('permission denied');
  expect(failure.original).toBe(original);
});
