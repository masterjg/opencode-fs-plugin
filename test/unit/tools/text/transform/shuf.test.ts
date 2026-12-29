import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ShuffleShufLines } from '@/tools/text/transform/shuf/shuffle-shuf-lines.js';
import { ShufTool } from '@/tools/text/transform/shuf-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const HEAD_RECORD_COUNT = 2;
const PAIR_RECORD_COUNT = 2;
const PIPED_RECORD_COUNT = 2;
const SINGLE_RECORD_COUNT = 1;
const SINGLE_RECORD_HEAD_COUNT = 1;

it('splits and shuffles delimited records with optional head limits', (): void => {
  const shuffler = new ShuffleShufLines();
  expect([...shuffler.shuffle('a\nb\nc\n', '\n')].sort()).toEqual([
    'a',
    'b',
    'c',
  ]);
  expect(shuffler.shuffle(
    'a\nb\nc\n',
    '\n',
    HEAD_RECORD_COUNT,
  )).toHaveLength(HEAD_RECORD_COUNT);
  expect(shuffler.shuffle('a\nb', '\n')).toHaveLength(PAIR_RECORD_COUNT);
  expect([...shuffler.shuffle('a\0b\0', '\0')].sort()).toEqual(['a', 'b']);
  expect(shuffler.shuffle('', '\n')).toEqual([]);
});

it('shuffles stdin and NUL records', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new ShufTool();
    const piped = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('a\nb\n'),
    );
    const rows = textToolSupport.text(piped).trimEnd()
      .split('\n');
    expect(rows.sort()).toEqual(['a', 'b']);
    expect(piped.metadata).toEqual({ lines: PIPED_RECORD_COUNT });
    const nul = await textToolSupport.run(
      tool,
      ctx,
      { headCount: SINGLE_RECORD_HEAD_COUNT, zeroTerminated: true },
      textToolSupport.stdin('a\0b\0'),
    );
    expect(['a\0', 'b\0']).toContain(textToolSupport.text(nul));
    expect(nul.metadata).toEqual({ lines: SINGLE_RECORD_COUNT });
  });
});

it('shuffles empty input and exposes tool metadata', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new ShufTool();
    const empty = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin(''),
    );
    expect(textToolSupport.text(empty)).toBe('');
    expect(empty.metadata).toEqual({ lines: CollectionSizes.empty });
    toolMetadataSupport.assert(
      tool,
      'shuf',
      false,
      'source',
    );
  });
});

it('shuffles file records', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('x.txt', 'x\ny\n');
    const files = await textToolSupport.run(
      new ShufTool(),
      ctx,
      { paths: ['x.txt'] },
    );
    expect(textToolSupport.text(files).trimEnd()
      .split('\n')
      .sort()).toEqual(['x', 'y']);
  });
});
