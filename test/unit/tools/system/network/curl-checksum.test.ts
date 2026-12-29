import * as crypto from 'node:crypto';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { curlFetchSupport } from '@support/tools/system/network/curl-fetch-support.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { NO_VALUE } from '@/core/support/no-value.js';

const EMPTY_DOWNLOAD_BYTE_COUNT = 0;
const URL_TEXT = 'http://example.test/text';
const TEXT = 'hello world\n';
const TEXT_BYTES = 12;
const HTTP_OK = 200;
const MD5 = crypto.createHash('md5').update(TEXT)
  .digest('hex');
const SHA1 = crypto.createHash('sha1').update(TEXT)
  .digest('hex');
const SHA256 = crypto.createHash('sha256').update(TEXT)
  .digest('hex');
const SHA512 = crypto.createHash('sha512').update(TEXT)
  .digest('hex');
const CHECKSUM_CASES: readonly (readonly [string, string])[] = [
  [`md5:${MD5}`, MD5],
  [`sha1:${SHA1}`, SHA1],
  [`sha256:${SHA256}`, SHA256],
  [`sha512:${SHA512.toUpperCase()}`, SHA512],
  [SHA256, SHA256],
];

it('verifies every supported checksum algorithm', async (): Promise<void> => {
  await Promise.all(CHECKSUM_CASES.map(async ([checksum, expected]): Promise<void> => {
    await curlSystemSupport.withFetch([curlFetchSupport.text(TEXT)], async (fixture): Promise<void> => {
      const call = curlSystemSupport.calls(new CurlTool(), fixture);
      const result = await call.invoke({ checksum, url: URL_TEXT });
      expect(result.metadata).toMatchObject({ checksum: expected, sha256: SHA256 });
    });
  }));
});

it('downloads bodies atomically with checksums and permission entries', async (): Promise<void> => {
  await curlSystemSupport.withFetch([curlFetchSupport.text(TEXT)], async (fixture): Promise<void> => {
    await fixture.mkdir('downloads');
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    const result = await call.invoke({
      checksum: `sha256:${SHA256}`,
      output: 'downloads/text.txt',
      url: URL_TEXT,
    });
    expect(curlSystemSupport.text(result)).toBe('Downloaded 12 bytes to downloads/text.txt\n');
    expect(result.metadata).toMatchObject({
      bytes: TEXT_BYTES,
      checksum: SHA256,
      output: 'downloads/text.txt',
    });
    expect(await fixture.read('downloads/text.txt')).toBe(TEXT);
    expect(fixture.permission.requests).toHaveLength(CollectionSizes.single);
    const [entries] = fixture.permission.requests;
    const [entry] = entries ?? [];
    expect(entry?.target.requested).toBe('downloads/text.txt');
  });
});

it('downloads empty bodies without a checksum', async (): Promise<void> => {
  const empty = new Response(null, { status: HTTP_OK });
  await curlSystemSupport.withFetch([empty], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    const result = await call.invoke({ output: 'empty.txt', url: URL_TEXT });
    expect(curlSystemSupport.text(result)).toBe('Downloaded 0 bytes to empty.txt\n');
    expect(result.metadata).toMatchObject({ bytes: EMPTY_DOWNLOAD_BYTE_COUNT, checksum: NO_VALUE });
    expect(await fixture.read('empty.txt')).toBe('');
  });
});

it('removes temporary files after checksum mismatches and reports failures', async (): Promise<void> => {
  await curlSystemSupport.withFetch([
    curlFetchSupport.text(TEXT),
    curlFetchSupport.text(TEXT),
    curlFetchSupport.text(TEXT),
    curlFetchSupport.text(TEXT),
  ], async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await call.fail({
      checksum: 'sha256:deadbeef',
      output: 'mismatch.txt',
      url: URL_TEXT,
    }, { code: 'checksum' });
    expect(await fixture.runtime.fs.readdir(fixture.root)).toEqual([]);
    await call.fail({ checksum: 'nope', url: URL_TEXT }, { code: 'invalid' });
    await call.fail({ checksum: 'sha256:zzzz', url: URL_TEXT }, { code: 'invalid' });
    await call.fail({ checksum: 'sha256', url: URL_TEXT }, { code: 'invalid' });
  });
});

it('rejects checksum mismatches in body results', async (): Promise<void> => {
  const responses = [curlFetchSupport.text(TEXT), curlFetchSupport.text(TEXT)];
  const checksums = ['sha256:deadbeef', 'md5:0000'];
  await curlSystemSupport.withFetch(responses, async (fixture): Promise<void> => {
    const call = curlSystemSupport.calls(new CurlTool(), fixture);
    await Promise.all(checksums.map(async (checksum): Promise<void> => {
      await call.fail({ checksum, url: URL_TEXT }, { code: 'checksum' });
    }));
  });
});
