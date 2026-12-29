import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { ChunkPlanner as SplitChunkPlanner } from '@/tools/text/transform/split/chunk-planner.js';
import { SplitTool } from '@/tools/text/transform/split-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { WriteSplitChunks } from '@/tools/text/transform/split/write-split-chunks.js';

const CHUNK_BYTE_SIZE = 2;
const EXPECTED_BYTE_CHUNK_COUNT = 3;
const EXPECTED_CHUNK_COUNT = 2;
const NAME_COUNT = 27;
const OVER_CAPACITY = 11;
const PAIR_LINE_CHUNK_SIZE = 2;
const SINGLE_BYTE_CHUNK_SIZE = 1;
const SINGLE_LINE_CHUNK_SIZE = 1;
const SINGLE_SUFFIX_LENGTH = 1;
const THREE_CHUNK_COUNT = 3;
const TWO_CHUNK_COUNT = 2;
const TWO_SUFFIX_LENGTH = 2;

/** Allocates an empty buffer for split boundary cases. */
const emptyBuffer = (): Buffer => Buffer.alloc(CollectionSizes.empty);

/** Splits text into chunks at the requested line size. */
const linesOf = async function linesOf(
  planner: SplitChunkPlanner,
  text: string,
  size: number,
): Promise<string[]> {
  const chunks = await planner.lines(Buffer.from(text), size);
  return chunks.map((chunk: Buf): string => chunk.toString());
};

it('plans byte chunks and line chunks', async (): Promise<void> => {
  const planner = new SplitChunkPlanner();
  const bytes = planner.bytes(Buffer.from('abcde'), CHUNK_BYTE_SIZE);
  expect(bytes.map((chunk: Buf): string => chunk.toString())).toEqual([
    'ab',
    'cd',
    'e',
  ]);
  expect(planner.bytes(emptyBuffer(), CHUNK_BYTE_SIZE)).toEqual([emptyBuffer()]);
  expect(await linesOf(
    planner,
    'a\nb\n',
    SINGLE_LINE_CHUNK_SIZE,
  )).toEqual(['a\n', 'b\n']);
  expect(await linesOf(
    planner,
    'a\nb',
    PAIR_LINE_CHUNK_SIZE,
  )).toEqual(['a\nb']);
  expect(await linesOf(
    planner,
    'a\nb\nc\n',
    PAIR_LINE_CHUNK_SIZE,
  )).toEqual(['a\nb\n', 'c\n']);
  expect(await linesOf(
    planner,
    '',
    SINGLE_LINE_CHUNK_SIZE,
  )).toEqual(['']);
});

it('builds alphabetic and numeric chunk names', (): void => {
  const planner = new SplitChunkPlanner();
  const alphabetic = planner.names(TWO_CHUNK_COUNT, {
    additional: '--',
    numeric: false,
    prefix: 'p',
    suffixLength: SINGLE_SUFFIX_LENGTH,
  });
  expect(alphabetic).toEqual(['pa--', 'pb--']);
  expect(planner.names(TWO_CHUNK_COUNT, {
    additional: '',
    numeric: true,
    prefix: '',
    suffixLength: TWO_SUFFIX_LENGTH,
  })).toEqual(['00', '01']);
  expect(planner.names(NAME_COUNT, {
    additional: '',
    numeric: false,
    prefix: '',
    suffixLength: TWO_SUFFIX_LENGTH,
  }).at(SequenceIndexes.previous)).toBe('ba');
});

it('validates chunk capacity for alphabetic and numeric suffixes', (): void => {
  const planner = new SplitChunkPlanner();
  expect(() => planner.validateCapacity(
    TWO_CHUNK_COUNT,
    SINGLE_SUFFIX_LENGTH,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    THREE_CHUNK_COUNT,
    SINGLE_SUFFIX_LENGTH,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    OVER_CAPACITY,
    SINGLE_SUFFIX_LENGTH,
    true,
  )).toThrow();
});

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
