import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { errorSupport } from '@support/error-support.js';

const MAX_DOWNLOAD_BYTES = 5;

const URL_TEXT = 'http://example.test/text';

const TEXT = 'hello world\n';

it('propagates fetch permission denials unchanged', async (): Promise<void> => {
  const denied = new Error('denied');
  await curlSystemSupport.withFetch([curlFetchSupport.text(TEXT)], async (fixture): Promise<void> => {
    Object.assign(fixture.permission, {
      /**
       * Asserts the trusted.
       */
      assertTrusted: async (): Promise<void> => {
        await Promise.resolve();
        throw denied;
      },
    });
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await expect(call.invoke({ url: URL_TEXT })).rejects.toBe(denied);
  });
});

it('propagates output permission denials unchanged', async (): Promise<void> => {
  const denied = new Error('write denied');
  await curlSystemSupport.withFetch([curlFetchSupport.text(TEXT)], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    Object.assign(fixture.permission, {
      /**
       * Asserts the configured value.
       */
      assert: async (): Promise<void> => await Promise.reject(denied),
    });
    const failure = await call.error({ output: 'denied.txt', url: URL_TEXT });
    expect(failure).toBe(denied);
    expect(await fixture.runtime.fs.readdir(fixture.root)).toEqual([]);
  });
});

it('fails downloads with missing parent directories', async (): Promise<void> => {
  await curlSystemSupport.withFetch([curlFetchSupport.text(TEXT)], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ output: 'missing/out.txt', url: URL_TEXT }, { code: 'not-found' });
  });
});

it('cleans temporary files when downloaded bodies exceed maxBytes', async (): Promise<void> => {
  const chunks = [Buffer.from('123456')];
  await curlSystemSupport.withFetch([curlFetchSupport.stream(chunks)], async (fixture): Promise<void> => {
    const directory: string = await fixture.mkdir('out');
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({
      maxBytes: MAX_DOWNLOAD_BYTES,
      output: 'out/big.txt',
      url: URL_TEXT,
    }, { code: 'invalid' });
    expect(await fixture.runtime.fs.readdir(directory)).toEqual([]);
  });
});

it('cleans temporary files when response streams fail during downloads', async (): Promise<void> => {
  const broken = curlFetchSupport.failingStream(new Error('download broke'));
  await curlSystemSupport.withFetch([broken], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    const directory: string = await fixture.mkdir('out');
    const failure = await call.error({ output: 'out/file.txt', url: URL_TEXT });
    expect(failure).toMatchObject({ code: 'io' });
    expect(failure.message).toContain('download broke');
    expect(await fixture.runtime.fs.readdir(directory)).toHaveLength(CollectionSizes.empty);
  });
});

it('maps rename failures and ignores cleanup failures', async (): Promise<void> => {
  const scripted = curlFetchSupport.scripted([curlFetchSupport.text(TEXT)]);
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({ output: 'rename.txt', url: URL_TEXT }, { code: 'access', message: 'rename denied' });
  }, {
    fetch: scripted.fetch,
    fs: {
      rename: errorSupport.failingFs('EACCES', 'rename denied'),
      rm: errorSupport.failingFs('EACCES', 'rm denied'),
    },
  });
});
