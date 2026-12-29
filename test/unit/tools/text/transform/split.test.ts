import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ChunkPlanner as SplitChunkPlanner } from '@/tools/text/transform/split/chunk-planner.js';
import { SplitTool } from '@/tools/text/transform/split-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { WriteSplitChunks } from '@/tools/text/transform/split/write-split-chunks.js';

const NAME_COUNT = 27;
const OVER_CAPACITY = 11;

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
  const bytes = planner.bytes(Buffer.from('abcde'), Digits.two);
  expect(bytes.map((chunk: Buf): string => chunk.toString())).toEqual([
    'ab',
    'cd',
    'e',
  ]);
  expect(planner.bytes(Buffer.alloc(Digits.zero), Digits.two)).toEqual([Buffer.alloc(Digits.zero)]);
  expect(await linesOf(
    planner,
    'a\nb\n',
    Digits.one,
  )).toEqual(['a\n', 'b\n']);
  expect(await linesOf(
    planner,
    'a\nb',
    Digits.two,
  )).toEqual(['a\nb']);
  expect(await linesOf(
    planner,
    'a\nb\nc\n',
    Digits.two,
  )).toEqual(['a\nb\n', 'c\n']);
  expect(await linesOf(
    planner,
    '',
    Digits.one,
  )).toEqual(['']);
});

it('builds alphabetic and numeric chunk names', (): void => {
  const planner = new SplitChunkPlanner();
  const alphabetic = planner.names(Digits.two, {
    additional: '--',
    numeric: false,
    prefix: 'p',
    suffixLength: Digits.one,
  });
  expect(alphabetic).toEqual(['pa--', 'pb--']);
  expect(planner.names(Digits.two, {
    additional: '',
    numeric: true,
    prefix: '',
    suffixLength: Digits.two,
  })).toEqual(['00', '01']);
  expect(planner.names(NAME_COUNT, {
    additional: '',
    numeric: false,
    prefix: '',
    suffixLength: Digits.two,
  }).at(-Digits.one)).toBe('ba');
});

it('validates chunk capacity for alphabetic and numeric suffixes', (): void => {
  const planner = new SplitChunkPlanner();
  expect(() => planner.validateCapacity(
    Digits.two,
    Digits.one,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    Digits.three,
    Digits.one,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    OVER_CAPACITY,
    Digits.one,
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
        lines: Digits.two,
        numeric: true,
        prefix: 'p',
        suffixLength: Digits.two,
      },
      textToolSupport.stdin('a\nb\nc\n'),
    );
    expect(textToolSupport.text(piped)).toBe('');
    expect(piped.metadata).toEqual({
      chunks: Digits.two,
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
      bytes: Digits.two,
      input: 'in.txt',
      prefix: 'x',
    });
    expect(bytes.metadata).toEqual({
      chunks: Digits.three,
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
      { bytes: Digits.one, lines: Digits.one },
    );
    await textToolSupport.rejects(
      tool,
      ctx,
      {
        bytes: Digits.one,
        numeric: true,
        suffixLength: Digits.one,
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
