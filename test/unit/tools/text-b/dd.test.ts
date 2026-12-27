import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { CopyDdData } from '@/tools/dd/copy-dd-data.js';
import { DdTool } from '@/tools/dd-tool.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ParseDdCount } from '@/tools/dd/parse-dd-count.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_BLOCK_SIZE = 512;

it('calculates dd budgets with defaults and explicit options', (): void => {
  const calculator = new ParseDdCount();
  expect(calculator.budget({}, FOUR)).toEqual({
    maxBytes: Number.POSITIVE_INFINITY,
    seekBytes: ZERO,
    skipBytes: ZERO,
  });
  expect(calculator.budget({
    count: TWO,
    seek: ONE,
    skip: TWO,
  }, FOUR)).toEqual({
    maxBytes: EIGHT,
    seekBytes: FOUR,
    skipBytes: EIGHT,
  });
});

it('copies with skip and max limits', async (): Promise<void> => {
  const copier = new CopyDdData();
  const limited = await copier.copy(
    textToolSupport.streamChunks([Buffer.from('ab'), Buffer.from('cdefgh')]),
    {
      maxBytes: FOUR,
      seekBytes: ZERO,
      skipBytes: TWO,
    },
    new AbortController().signal,
  );
  expect(limited.copied).toBe(FOUR);
  expect(limited.chunks.map((chunk: Buf): string => chunk.toString()).join('')).toBe('cdef');
});

it('copies unbounded data and aborts on a cancelled signal', async (): Promise<void> => {
  const copier = new CopyDdData();
  const unbounded = await copier.copy(
    textToolSupport.streamChunks([Buffer.from('xyz')]),
    {
      maxBytes: Number.POSITIVE_INFINITY,
      seekBytes: ZERO,
      skipBytes: ZERO,
    },
    new AbortController().signal,
  );
  expect(unbounded.copied).toBe(THREE);
  await expect(copier.copy(
    textToolSupport.streamChunks([Buffer.from('a')]),
    {
      maxBytes: ONE,
      seekBytes: ZERO,
      skipBytes: ZERO,
    },
    AbortSignal.abort(),
  )).rejects.toMatchObject({ code: 'interrupted' });
});

it('copies stdin to stdout with seek padding', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const result = await textToolSupport.run(
      new DdTool(),
      ctx,
      {
        blockSize: TWO,
        count: ONE,
        seek: ONE,
        skip: ONE,
      },
      textToolSupport.stdin('abcdef'),
    );
    expect(result.stdout.equals(Buffer.concat([Buffer.alloc(TWO), Buffer.from('cd')]))).toBe(true);
    expect(result.metadata).toEqual({
      blockSize: TWO,
      bytes: TWO,
      records: ONE,
    });
  });
});

it('copies stdin without seek padding', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const result = await textToolSupport.run(
      new DdTool(),
      ctx,
      { blockSize: TWO },
      textToolSupport.stdin('xy'),
    );
    expect(textToolSupport.text(result)).toBe('xy');
    expect(result.metadata).toEqual({
      blockSize: TWO,
      bytes: TWO,
      records: ONE,
    });
  });
});

it('copies files to outputs with transfer summaries', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('in.txt', 'abcde');
    const status = await textToolSupport.run(new DdTool(), ctx, {
      blockSize: TWO,
      input: 'in.txt',
      output: 'out.txt',
      skip: ONE,
      status: true,
    });
    expect(textToolSupport.text(status)).toBe('2+0 records in\n2+0 records out\n3 bytes copied\n');
    expect(status.metadata).toEqual({
      blockSize: TWO,
      bytes: THREE,
      records: TWO,
    });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/out.txt`, 'utf8')).toBe('cde');
  });
});

it('honors output seek and empty input with empty output', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('in.txt', 'abcde');
    await fixture.write('empty.txt', '');
    const tool = new DdTool();
    const seek = await textToolSupport.run(tool, ctx, {
      blockSize: TWO,
      count: ONE,
      input: 'in.txt',
      output: 'seek.txt',
      seek: ONE,
    });
    expect(textToolSupport.text(seek)).toBe('');
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/seek.txt`, 'utf8'))
      .toBe('\0\0ab');
    const empty = await textToolSupport.run(tool, ctx, {
      input: 'empty.txt',
      output: 'empty-out.txt',
    });
    expect(empty.metadata).toEqual({
      blockSize: DEFAULT_BLOCK_SIZE,
      bytes: ZERO,
      records: ZERO,
    });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/empty-out.txt`, 'utf8')).toBe('');
  });
});

it('rejects missing dd input and exposes tool metadata', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new DdTool();
    await expect(textToolSupport.run(
      tool,
      ctx,
      {},
    )).rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.run(
      tool,
      ctx,
      { input: 'missing.txt' },
    ))
      .rejects.toMatchObject({ code: 'not-found' });
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('dd');
    expect(tool.mutates).toBe(true);
    expect(tool.pipeable).toBe(false);
    expect(tool.schema.type).toBe('object');
  });
});
