import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ExtractStrings } from '@/tools/text/read/strings/extract-strings.js';
import { StringsTool } from '@/tools/text/read/strings-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const EXPECTED_FILE_COUNT = 2;
const MIN_STRING_LENGTH = 2;
const NUL_BYTE = 0;
const SOH_BYTE = 1;

it('extracts printable ASCII runs and handles no matches', (): void => {
  const extractor = new ExtractStrings();
  expect(extractor.extract(Buffer.from([NUL_BYTE, SOH_BYTE]), MIN_STRING_LENGTH)).toBe('');
  expect(extractor.extract(Buffer.from('\x00ab\x01abc'), MIN_STRING_LENGTH)).toBe('ab\nabc\n');
});

it('extracts strings from stdin with default length', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new StringsTool();
    const piped = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('abcd'),
    );
    expect(textToolSupport.text(piped)).toBe('abcd\n');
    expect(piped.metadata).toEqual({ files: CollectionSizes.empty });
  });
});

it('extracts strings from files and exposes tool metadata', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.bin', 'xy');
    await fixture.write('b.bin', 'abcdef');
    const tool = new StringsTool();
    const files = await textToolSupport.run(tool, ctx, {
      minLength: MIN_STRING_LENGTH,
      paths: ['a.bin', 'b.bin'],
    });
    expect(textToolSupport.text(files)).toBe('xy\nabcdef\n');
    expect(files.metadata).toEqual({ files: EXPECTED_FILE_COUNT });
    toolMetadataSupport.assert(
      tool,
      'strings',
      false,
      'source',
    );
  });
});
