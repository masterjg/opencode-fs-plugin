import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const URL_ROOT = 'http://example.test/root';
const URL_TEXT = 'http://example.test/text';
const URL_LOOP = 'http://example.test/loop';
const URL_OTHER = 'https://other.test/text';
const TEXT = 'hello world\n';
const HTTP_FOUND = 302;
const MAX_REDIRECTS = 2;
const STATUS_303 = 303;

it('follows redirects, rewrites POST to GET, and checks each hop', async (): Promise<void> => {
  const responses = [curlFetchSupport.redirect('/text'), curlFetchSupport.text(TEXT)];
  await curlSystemSupport.withFetch(responses, async (fixture, scripted): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    const result = await call.invoke({
      body: 'payload',
      method: 'POST',
      url: URL_ROOT,
    });
    expect(curlSystemSupport.text(result)).toBe(TEXT);
    expect(result.metadata).toMatchObject({ method: 'POST', url: URL_TEXT });
    expect(scripted.requests).toMatchObject([
      {
        body: 'payload',
        headers: {},
        method: 'POST',
        url: URL_ROOT,
      },
      {
        body: null,
        headers: {},
        method: 'GET',
        url: URL_TEXT,
      },
    ]);
    expect(fixture.permission.trusted).toEqual([[URL_ROOT], [URL_TEXT]]);
  });
});

it('handles 303 redirects and cancels redirect bodies', async (): Promise<void> => {
  const responses = [curlFetchSupport.redirect(
    '/text',
    STATUS_303,
    'moved',
  ), curlFetchSupport.text(TEXT)];
  await curlSystemSupport.withFetch(responses, async (fixture, scripted): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    expect(await call.text({
      body: 'payload',
      method: 'POST',
      url: URL_ROOT,
    })).toBe(TEXT);
    expect(scripted.requests).toMatchObject([
      {
        body: 'payload',
        method: 'POST',
        url: URL_ROOT,
      },
      {
        body: null,
        method: 'GET',
        url: URL_TEXT,
      },
    ]);
  });
});

it('returns redirect responses when followRedirects is false', async (): Promise<void> => {
  const responses = [curlFetchSupport.redirect(
    '/text',
    HTTP_FOUND,
    'manual',
  )];
  await curlSystemSupport.withFetch(responses, async (fixture, scripted): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    const result = await call.invoke({ followRedirects: false, url: URL_ROOT });
    expect(curlSystemSupport.text(result)).toBe('manual');
    expect(result.metadata).toMatchObject({
      headers: curlFetchSupport.headers([['location', '/text']]),
      status: HTTP_FOUND,
    });
    expect(scripted.requests).toHaveLength(CollectionSizes.single);
    expect(fixture.permission.trusted).toEqual([[URL_ROOT]]);
  });
});

it('bounds redirect loops by maxRedirects', async (): Promise<void> => {
  const responses = [
    curlFetchSupport.redirect('/loop'),
    curlFetchSupport.redirect('/loop'),
    curlFetchSupport.redirect('/loop'),
  ];
  await curlSystemSupport.withFetch(responses, async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail(
      { maxRedirects: MAX_REDIRECTS, url: URL_LOOP },
      { code: 'io', message: 'Too many redirects (max 2).' },
    );
  });
});

it('swallows redirect body cancellation failures', async (): Promise<void> => {
  const responses = [
    curlFetchSupport.cancelFailingRedirect('/text', HTTP_FOUND),
    curlFetchSupport.text(TEXT),
  ];
  await curlSystemSupport.withFetch(responses, async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    expect(await call.text({ url: URL_ROOT })).toBe(TEXT);
  });
});

it('rejects invalid and unsupported redirect targets', async (): Promise<void> => {
  const invalid = curlFetchSupport.redirect('http://[bad');
  await curlSystemSupport.withFetch([invalid], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_ROOT }, { code: 'io' });
  });
  const unsupported = curlFetchSupport.redirect('ftp://example.test/file');
  await curlSystemSupport.withFetch([unsupported], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_ROOT }, { code: 'unsupported' });
  });
});

it('enforces cross-origin redirect header policy through the follower', async (): Promise<void> => {
  const auth = curlFetchSupport.headers([['Authorization', 'secret']]);
  await curlSystemSupport.withFetch([curlFetchSupport.redirect(URL_OTHER)], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ headers: auth, url: 'https://example.test/root' }, { code: 'unsupported' });
  });
  const safe = curlFetchSupport.headers([['accept', '*/*']]);
  const responses = [
    curlFetchSupport.redirect('http://other.test/text'),
    curlFetchSupport.text(TEXT),
  ];
  await curlSystemSupport.withFetch(responses, async (fixture, scripted): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    expect(await call.text({ headers: safe, url: 'http://example.test/root' })).toBe(TEXT);
    expect(scripted.requests[SequenceIndexes.next]?.headers).toEqual(safe);
  });
});
