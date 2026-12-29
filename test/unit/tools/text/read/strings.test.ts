import { expect, it } from 'vitest';
import { ExtractStrings } from '@/tools/text/read/strings/extract-strings.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { StringsTool } from '@/tools/text/read/strings-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('extracts printable ASCII runs and handles no matches', (): void => {
  const extractor = new ExtractStrings();
  expect(extractor.extract(Buffer.from([ZERO, ONE]), TWO)).toBe('');
  expect(extractor.extract(Buffer.from('\x00ab\x01abc'), TWO)).toBe('ab\nabc\n');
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
    expect(piped.metadata).toEqual({ files: ZERO });
  });
});

it('extracts strings from files and exposes tool metadata', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('a.bin', 'xy');
    await fixture.write('b.bin', 'abcdef');
    const tool = new StringsTool();
    const files = await textToolSupport.run(tool, ctx, {
      minLength: TWO,
      paths: ['a.bin', 'b.bin'],
    });
    expect(textToolSupport.text(files)).toBe('xy\nabcdef\n');
    expect(files.metadata).toEqual({ files: TWO });
    toolMetadataSupport.assert(
      tool,
      'strings',
      false,
      'source',
    );
  });
});
