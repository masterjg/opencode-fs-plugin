import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { DdData as CopyDdData } from '@/tools/filesystem/create/dd/copy/dd-data.js';
import { ddSupport } from '@support/tools/filesystem/dd-support.js';
import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ParseDdCount } from '@/tools/filesystem/create/dd/parse-dd-count.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

/** Expected metadata for two-byte stdin streams. */
const STDIN_METADATA = {
  blockSize: Digits.two,
  bytes: Digits.two,
  records: Digits.one,
};

const DEFAULT_BLOCK_SIZE = 512;

it('calculates dd budgets with defaults and explicit options', (): void => {
  const calculator = new ParseDdCount();
  expect(calculator.budget({}, Digits.four)).toEqual({
    maxBytes: Number.POSITIVE_INFINITY,
    seekBytes: Digits.zero,
    skipBytes: Digits.zero,
  });
  expect(calculator.budget({
    count: Digits.two,
    seek: Digits.one,
    skip: Digits.two,
  }, Digits.four)).toEqual({
    maxBytes: Digits.eight,
    seekBytes: Digits.four,
    skipBytes: Digits.eight,
  });
});

it('copies with skip and max limits', async (): Promise<void> => {
  const copier = new CopyDdData();
  const limited = await copier.copy(
    textToolSupport.streamChunks([Buffer.from('ab'), Buffer.from('cdefgh')]),
    {
      maxBytes: Digits.four,
      seekBytes: Digits.zero,
      skipBytes: Digits.two,
    },
    new AbortController().signal,
  );
  expect(limited.copied).toBe(Digits.four);
  expect(limited.chunks.map((chunk: Buf): string => chunk.toString()).join('')).toBe('cdef');
});

it('copies unbounded data and aborts on a cancelled signal', async (): Promise<void> => {
  const copier = new CopyDdData();
  const unbounded = await copier.copy(
    textToolSupport.streamChunks([Buffer.from('xyz')]),
    {
      maxBytes: Number.POSITIVE_INFINITY,
      seekBytes: Digits.zero,
      skipBytes: Digits.zero,
    },
    new AbortController().signal,
  );
  expect(unbounded.copied).toBe(Digits.three);
  await expect(copier.copy(
    textToolSupport.streamChunks([Buffer.from('a')]),
    {
      maxBytes: Digits.one,
      seekBytes: Digits.zero,
      skipBytes: Digits.zero,
    },
    AbortSignal.abort(),
  )).rejects.toMatchObject({ code: 'interrupted' });
});

it('copies stdin to stdout with seek padding', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const result = await ddSupport.runStdin(ctx, {
      blockSize: Digits.two,
      count: Digits.one,
      seek: Digits.one,
      skip: Digits.one,
    }, 'abcdef');
    expect(result.stdout.equals(Buffer.concat([Buffer.alloc(Digits.two), Buffer.from('cd')]))).toBe(true);
    expect(result.metadata).toEqual(STDIN_METADATA);
  });
});

it('copies stdin without seek padding', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const plain = await ddSupport.runStdin(
      ctx,
      { blockSize: Digits.two },
      'xy',
    );
    expect(textToolSupport.text(plain)).toBe('xy');
    expect(plain.metadata).toMatchObject(STDIN_METADATA);
  });
});

it('copies files to outputs with transfer summaries', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('in.txt', 'abcde');
    const status = await textToolSupport.run(new DdTool(), ctx, {
      blockSize: Digits.two,
      input: 'in.txt',
      output: 'out.txt',
      skip: Digits.one,
      status: true,
    });
    expect(textToolSupport.text(status)).toBe('2+0 records in\n2+0 records out\n3 bytes copied\n');
    expect(status.metadata).toEqual({
      blockSize: Digits.two,
      bytes: Digits.three,
      records: Digits.two,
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
      blockSize: Digits.two,
      count: Digits.one,
      input: 'in.txt',
      output: 'seek.txt',
      seek: Digits.one,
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
      bytes: Digits.zero,
      records: Digits.zero,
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
