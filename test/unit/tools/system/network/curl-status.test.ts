import { expect, it } from 'vitest';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { CurlTool } from '@/tools/system/curl-tool.js';

const URL_TEXT = 'http://example.test/text';

const URL_ROOT = 'http://example.test/root';

const HTTP_FOUND = 302;

const NOT_FOUND = 404;

const BIG_REPEAT = 5000;

const BIG_BODY = 'x'.repeat(BIG_REPEAT);

const NOT_FOUND_TEXT = 'Not Found';

it('reports empty and short failure status bodies with a bounded snippet', async (): Promise<void> => {
  const responses = [
    new Response(null, { status: NOT_FOUND, statusText: NOT_FOUND_TEXT }),
    curlFetchSupport.text('nope\n', { status: NOT_FOUND, statusText: NOT_FOUND_TEXT }),
  ];
  await curlSystemSupport.withFetch(responses, async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);

    const emptyFailure = await call.error({ url: URL_TEXT });
    expect(emptyFailure).toMatchObject({ code: 'io', message: `HTTP 404 Not Found for ${URL_TEXT}` });
    const bodyFailure = await call.error({ url: URL_TEXT });
    expect(bodyFailure.message).toBe(`HTTP 404 Not Found for ${URL_TEXT}: nope`);
  });
});

it('bounds very large failure snippets', async (): Promise<void> => {
  const response = curlFetchSupport.text(BIG_BODY, {
    status: NOT_FOUND,
    statusText: NOT_FOUND_TEXT,
  });
  await curlSystemSupport.withFetch([response], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);

    const failure = await call.error({ url: URL_TEXT });
    expect(failure.message).toMatch(/x{100}/u);
    expect(failure.code).toBe('io');
  });
});

it('honors failOnError, manual redirects, and redirect failure statuses', async (): Promise<void> => {
  const ignoredBody = curlFetchSupport.text('nope\n', { status: NOT_FOUND, statusText: NOT_FOUND_TEXT });

  const manualRedirect = curlFetchSupport.redirect('/next');

  const redirectFailure = new Response(null, { status: HTTP_FOUND, statusText: 'Found' });
  await curlSystemSupport.withFetch([
    ignoredBody,
    manualRedirect,
    redirectFailure,
  ], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);

    const ignored = await call.invoke({ failOnError: false, url: URL_TEXT });
    expect(curlSystemSupport.text(ignored)).toBe('nope\n');
    expect(ignored.metadata).toMatchObject({ status: NOT_FOUND });
    const manual = await call.invoke({ followRedirects: false, url: URL_ROOT });
    expect(curlSystemSupport.text(manual)).toBe('');
    expect(manual.metadata).toMatchObject({ status: HTTP_FOUND });
    const failure = await call.error({ url: URL_ROOT });
    expect(failure.message).toBe(`HTTP 302 Found for ${URL_ROOT}`);
  });
});
