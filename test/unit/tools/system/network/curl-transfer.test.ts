import * as crypto from 'node:crypto';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { NO_VALUE } from '@/core/support/no-value.js';

const EMPTY_RESPONSE_BYTE_COUNT = 0;
const MAX_RESPONSE_BYTE_COUNT = 5;
const URL_TEXT = 'http://example.test/text';
const TEXT = 'hello world\n';
const TEXT_BYTES = 12;
const BINARY = Buffer.from('0001fffe', 'hex');
const HTTP_OK = 200;
const SHA256_TEXT = crypto.createHash('sha256').update(TEXT)
  .digest('hex');
const SHA256_BINARY = crypto.createHash('sha256').update(BINARY)
  .digest('hex');
const RESPONSE_HEADERS = curlFetchSupport.headers([
  ['content-type', 'text/plain'],
  ['x-test', 'yes'],
]);
const JSON_HEADERS = curlFetchSupport.headers([['content-type', 'application/json']]);

it('fetches text with headers, metadata, and permission checks', async (): Promise<void> => {
  const response = curlFetchSupport.text(TEXT, { headers: RESPONSE_HEADERS, statusText: 'OK' });
  const requestHeaders = curlFetchSupport.headers([['X-Test', 'yes']]);
  await curlSystemSupport.withFetch([response], async (fixture, scripted): Promise<void> => {
    const result = await curlSystemSupport.invoke(new CurlTool(), fixture, {
      headers: requestHeaders,
      url: URL_TEXT,
    });
    expect(curlSystemSupport.text(result)).toBe(TEXT);
    expect(result.metadata).toMatchObject({
      bytes: TEXT_BYTES,
      checksum: NO_VALUE,
      headers: RESPONSE_HEADERS,
      method: 'GET',
      output: null,
      sha256: SHA256_TEXT,
      status: HTTP_OK,
      statusText: 'OK',
      url: URL_TEXT,
    });
    expect('checksum' in result.metadata).toBe(true);
    expect(scripted.requests).toEqual([{
      body: null,
      headers: requestHeaders,
      method: 'GET',
      url: URL_TEXT,
    }]);
    expect(fixture.permission.trusted).toContainEqual([URL_TEXT]);
  });
});

it('sends raw request bodies', async (): Promise<void> => {
  const requestHeaders = curlFetchSupport.headers([['X-Custom', '1']]);
  const response = curlFetchSupport.text('raw');
  await curlSystemSupport.withFetch([response], async (fixture, scripted): Promise<void> => {
    const raw = await curlSystemSupport.invoke(new CurlTool(), fixture, {
      body: 'payload',
      headers: requestHeaders,
      method: 'POST',
      url: URL_TEXT,
    });
    expect(curlSystemSupport.text(raw)).toBe('raw');
    expect(scripted.requests).toEqual([{
      body: 'payload',
      headers: requestHeaders,
      method: 'POST',
      url: URL_TEXT,
    }]);
  });
});

it('sends JSON request bodies with custom content types', async (): Promise<void> => {
  const customHeaders = curlFetchSupport.headers([['Content-Type', 'application/vnd.test+json']]);
  const response = curlFetchSupport.text('json-reply');
  await curlSystemSupport.withFetch([response], async (fixture, scripted): Promise<void> => {
    const json = await curlSystemSupport.invoke(new CurlTool(), fixture, {
      headers: customHeaders,
      json: { ok: true },
      method: 'PUT',
      url: URL_TEXT,
    });
    expect(curlSystemSupport.text(json)).toBe('json-reply');
    expect(scripted.requests).toEqual([{
      body: '{"ok":true}',
      headers: customHeaders,
      method: 'PUT',
      url: URL_TEXT,
    }]);
  });
});

it('sends HEAD requests and returns empty bodies', async (): Promise<void> => {
  const empty = new Response(null, { status: HTTP_OK });
  await curlSystemSupport.withFetch([empty], async (fixture, scripted): Promise<void> => {
    const head = await curlSystemSupport.invoke(new CurlTool(), fixture, {
      method: 'HEAD',
      url: URL_TEXT,
    });
    expect(head.stdout).toHaveLength(CollectionSizes.empty);
    expect(head.metadata).toMatchObject({ bytes: EMPTY_RESPONSE_BYTE_COUNT, checksum: NO_VALUE });
    expect(scripted.requests).toEqual([{
      body: null,
      headers: {},
      method: 'HEAD',
      url: URL_TEXT,
    }]);
  });
});

it('returns binary and JSON response bodies unchanged', async (): Promise<void> => {
  const responses = [
    curlFetchSupport.stream([BINARY]),
    curlFetchSupport.text('{"ok":true}', { headers: JSON_HEADERS }),
  ];
  await curlSystemSupport.withFetch(responses, async (fixture): Promise<void> => {
    const tool = new CurlTool();
    const binary = await curlSystemSupport.invoke(
      tool,
      fixture,
      { url: URL_TEXT },
    );
    expect([...binary.stdout]).toEqual([...BINARY]);
    expect(binary.metadata).toMatchObject({ bytes: BINARY.length, sha256: SHA256_BINARY });
    const json = await curlSystemSupport.invoke(
      tool,
      fixture,
      { url: URL_TEXT },
    );
    expect(JSON.parse(curlSystemSupport.text(json))).toEqual({ ok: true });
  });
});

it('enforces maxBytes limits while streaming response chunks', async (): Promise<void> => {
  const chunks = [Buffer.from('12345'), Buffer.from('67890')];
  await curlSystemSupport.withFetch([
    curlFetchSupport.text(TEXT),
    curlFetchSupport.stream(chunks),
  ], async (fixture): Promise<void> => {
    const tool = new CurlTool();
    const exact = await curlSystemSupport.invoke(tool, fixture, {
      maxBytes: TEXT_BYTES,
      url: URL_TEXT,
    });
    expect(curlSystemSupport.text(exact)).toBe(TEXT);
    await expect(curlSystemSupport.invoke(tool, fixture, {
      maxBytes: MAX_RESPONSE_BYTE_COUNT,
      url: URL_TEXT,
    })).rejects.toMatchObject({
      code: 'invalid',
      message: 'Response exceeded maxBytes (5).',
    });
  });
});
