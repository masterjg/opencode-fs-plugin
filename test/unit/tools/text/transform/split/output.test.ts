import { expect, it } from 'vitest';
import { SplitTool } from '@/tools/text/transform/split-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { WriteSplitChunks } from '@/tools/text/transform/split/write-split-chunks.js';

const CHUNK_BYTE_SIZE = 2;

const EXPECTED_BYTE_CHUNK_COUNT = 3;

const EXPECTED_CHUNK_COUNT = 2;

const PAIR_LINE_CHUNK_SIZE = 2;

const SINGLE_BYTE_CHUNK_SIZE = 1;

const SINGLE_LINE_CHUNK_SIZE = 1;

const SINGLE_SUFFIX_LENGTH = 1;

const TWO_SUFFIX_LENGTH = 2;

it('splits stdin lines into numeric chunk files', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    const piped = await textToolSupport.run(
      new SplitTool(),
      ctx,
      {
        additionalSuffix: '.txt',
        lines: PAIR_LINE_CHUNK_SIZE,
        numeric: true,
        prefix: 'p',
        suffixLength: TWO_SUFFIX_LENGTH,
      },
      textToolSupport.stdin('a\nb\nc\n'),
    );
    expect(textToolSupport.text(piped)).toBe('');
    expect(piped.metadata).toEqual({
      chunks: EXPECTED_CHUNK_COUNT,
      files: ['p00.txt', 'p01.txt'],
    });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/p00.txt`, 'utf8')).toBe('a\nb\n');
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/p01.txt`, 'utf8')).toBe('c\n');
  });
});

it('splits input files into byte chunks with default names', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('in.txt', 'abcde');
    const bytes = await textToolSupport.run(new SplitTool(), ctx, {
      bytes: CHUNK_BYTE_SIZE,
      input: 'in.txt',
      prefix: 'x',
    });
    expect(bytes.metadata).toEqual({
      chunks: EXPECTED_BYTE_CHUNK_COUNT,
      files: [
        'xaa',
        'xab',
        'xac',
      ],
    });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/xab`, 'utf8')).toBe('cd');
  });
});

it('validates split arguments and capacity limits', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SplitTool();
    await textToolSupport.rejects(
      tool,
      ctx,
      {},
    );
    await textToolSupport.rejects(
      tool,
      ctx,
      { bytes: SINGLE_BYTE_CHUNK_SIZE, lines: SINGLE_LINE_CHUNK_SIZE },
    );
    await textToolSupport.rejects(
      tool,
      ctx,
      {
        bytes: SINGLE_BYTE_CHUNK_SIZE,
        numeric: true,
        suffixLength: SINGLE_SUFFIX_LENGTH,
      },
      'invalid',
      textToolSupport.stdin('abcdefghijk'),
    );
  });
});

it('reports missing split output targets and metadata', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    await expect(new WriteSplitChunks().write(
      ctx,
      [Buffer.from('x')],
      [],
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    toolMetadataSupport.assert(
      new SplitTool(),
      'split',
      true,
      false,
    );
  });
});
