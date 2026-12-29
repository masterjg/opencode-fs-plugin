import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { DdData as CopyDdData } from '@/tools/filesystem/create/dd/copy/dd-data.js';
import { ddSupport } from '@support/tools/filesystem/dd-support.js';
import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ParseDdCount } from '@/tools/filesystem/create/dd/parse-dd-count.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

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
    const result = await ddSupport.runStdin(ctx, {
      blockSize: TWO,
      count: ONE,
      seek: ONE,
      skip: ONE,
    }, 'abcdef');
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
    const plain = await ddSupport.runStdin(
      ctx,
      { blockSize: TWO },
      'xy',
    );
    expect(textToolSupport.text(plain)).toBe('xy');
    expect(plain.metadata).toMatchObject({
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
    await textToolSupport.rejects(
      tool,
      ctx,
      {},
    );
    await textToolSupport.rejects(
      tool,
      ctx,
      { input: 'missing.txt' },
      'not-found',
    );
    toolMetadataSupport.assert(
      tool,
      'dd',
      true,
      'filter',
    );
  });
});
