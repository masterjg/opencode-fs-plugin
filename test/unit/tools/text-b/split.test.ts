import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SplitChunkPlanner } from '@/tools/split/split-chunk.js';
import { SplitTool } from '@/tools/split-tool.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { WriteSplitChunks } from '@/tools/split/write-split-chunks.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NAME_COUNT = 27;
const OVER_CAPACITY = 11;

const linesOf = async function linesOf(
  planner: Ro<SplitChunkPlanner>,
  text: string,
  size: number,
): Promise<string[]> {
  const chunks = await planner.lines(Buffer.from(text), size);
  return chunks.map((chunk: Buf): string => chunk.toString());
};

it('plans byte chunks and line chunks', async (): Promise<void> => {
  const planner = new SplitChunkPlanner();
  const bytes = planner.bytes(Buffer.from('abcde'), TWO);
  expect(bytes.map((chunk: Buf): string => chunk.toString())).toEqual([
    'ab',
    'cd',
    'e',
  ]);
  expect(planner.bytes(Buffer.alloc(ZERO), TWO)).toEqual([Buffer.alloc(ZERO)]);
  expect(await linesOf(
    planner,
    'a\nb\n',
    ONE,
  )).toEqual(['a\n', 'b\n']);
  expect(await linesOf(
    planner,
    'a\nb',
    TWO,
  )).toEqual(['a\nb']);
  expect(await linesOf(
    planner,
    'a\nb\nc\n',
    TWO,
  )).toEqual(['a\nb\n', 'c\n']);
  expect(await linesOf(
    planner,
    '',
    ONE,
  )).toEqual(['']);
});

it('builds alphabetic and numeric chunk names', (): void => {
  const planner = new SplitChunkPlanner();
  const alphabetic = planner.names(TWO, {
    additional: '--',
    numeric: false,
    prefix: 'p',
    suffixLength: ONE,
  });
  expect(alphabetic).toEqual(['pa--', 'pb--']);
  expect(planner.names(TWO, {
    additional: '',
    numeric: true,
    prefix: '',
    suffixLength: TWO,
  })).toEqual(['00', '01']);
  expect(planner.names(NAME_COUNT, {
    additional: '',
    numeric: false,
    prefix: '',
    suffixLength: TWO,
  }).at(-ONE)).toBe('ba');
});

it('validates chunk capacity for alphabetic and numeric suffixes', (): void => {
  const planner = new SplitChunkPlanner();
  expect(() => planner.validateCapacity(
    TWO,
    ONE,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    THREE,
    ONE,
    false,
  )).not.toThrow();
  expect(() => planner.validateCapacity(
    OVER_CAPACITY,
    ONE,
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
        lines: TWO,
        numeric: true,
        prefix: 'p',
        suffixLength: TWO,
      },
      textToolSupport.stdin('a\nb\nc\n'),
    );
    expect(textToolSupport.text(piped)).toBe('');
    expect(piped.metadata).toEqual({
      chunks: TWO,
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
      bytes: TWO,
      input: 'in.txt',
      prefix: 'x',
    });
    expect(bytes.metadata).toEqual({
      chunks: THREE,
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
    await expect(textToolSupport.run(
      tool,
      ctx,
      {},
    )).rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.run(
      tool,
      ctx,
      { bytes: ONE, lines: ONE },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.run(
      tool,
      ctx,
      {
        bytes: ONE,
        numeric: true,
        suffixLength: ONE,
      },
      textToolSupport.stdin('abcdefghijk'),
    )).rejects.toMatchObject({ code: 'invalid' });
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
    const tool = new SplitTool();
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('split');
    expect(tool.mutates).toBe(true);
    expect(tool.pipeable).toBe(false);
    expect(tool.schema.type).toBe('object');
  });
});
