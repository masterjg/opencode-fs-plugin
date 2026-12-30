import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { NO_VALUE } from '@/core/no-value.js';

const URL_TEXT = 'http://example.test/text';

const TEXT = 'hello world\n';

const TIMEOUT_INPUT = 100;

const INTERNAL_ERROR = 500;

it('rejects invalid URLs, schemes, and body combinations before fetching', async (): Promise<void> => {
  await curlSystemSupport.withFetch([], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: 'not a url' }, { code: 'invalid' });
    await call.fail({ url: 'ftp://example.test/file' }, { code: 'unsupported' });
    await call.fail({
      body: 'x',
      json: {},
      method: 'POST',
      url: URL_TEXT,
    }, { code: 'invalid' });
    await call.fail({ body: 'x', url: URL_TEXT }, { code: 'invalid' });
    expect(fixture.permission.trusted).toHaveLength(CollectionSizes.empty);
  });
});

it('maps connection failures to IO errors', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_TEXT }, { code: 'io', message: 'HTTP request failed: boom' });
    expect(fixture.permission.trusted).toContainEqual([URL_TEXT]);
  }, { fetch: curlFetchSupport.failing('boom') });
});

it('maps timeouts to interrupted errors and stops the timer', async (): Promise<void> => {
  const fetch = curlFetchSupport.rejectingOnAbort(curlFetchSupport.text(TEXT));

  /**
   * Handles the timer operation.
   *
   * @returns The resulting value.
   */
  const timer = (): NodeJS.Timeout => globalThis.setTimeout((): undefined => NO_VALUE, TIMEOUT_INPUT);
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ timeoutMs: TIMEOUT_INPUT, url: URL_TEXT }, {
      code: 'interrupted',
      message: 'HTTP request timed out after 100 ms.',
    });
  }, {
    fetch,

    /**
     * Sets the timeout.
     *
     * @param callback The callback input.
     * @returns The resulting value.
     */
    setTimeout: (callback: () => void): NodeJS.Timeout => {
      callback();
      return timer();
    },
  });
});

it('rejects already-aborted contexts without fetching', async (): Promise<void> => {
  const controller = new AbortController();
  controller.abort();
  const scripted = curlFetchSupport.scripted([curlFetchSupport.text(TEXT)]);
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_TEXT }, { code: 'interrupted', message: 'HTTP request aborted.' });
    expect(scripted.requests).toHaveLength(CollectionSizes.empty);
  }, {
    fetch: scripted.fetch,
    signal: controller.signal,
  });
});

it('forwards a context abort during fetch as an interrupted error', async (): Promise<void> => {
  const controller = new AbortController();

  /**
   * Handles the fetch operation.
   */
  const fetch = async (): Promise<Response> => {
    controller.abort();
    await Promise.resolve();
    throw new Error('aborted');
  };
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_TEXT }, { code: 'interrupted', message: 'HTTP request aborted.' });
  }, {
    fetch,
    signal: controller.signal,
  });
});

it('maps response stream failures in status snippets and body reads', async (): Promise<void> => {
  const statusFailure = curlFetchSupport.failingStream(new Error('body failed'), {
    status: INTERNAL_ERROR,
    statusText: 'Oops',
  });
  await curlSystemSupport.withFetch([statusFailure], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_TEXT }, { code: 'io', message: 'HTTP request failed: body failed' });
  });
  const bodyFailure = curlFetchSupport.failingStream(new Error('stream broke'));
  await curlSystemSupport.withFetch([bodyFailure], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ url: URL_TEXT }, { code: 'io', message: 'HTTP request failed: stream broke' });
  });
});
