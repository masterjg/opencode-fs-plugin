import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { DdData as CopyDdData } from '@/tools/filesystem/create/dd/copy/dd-data.js';
import { ddSupport } from '@support/tools/filesystem/dd-support.js';
import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import { ParseDdCount } from '@/tools/filesystem/create/dd/parse-dd-count.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const TWO_BYTE_BLOCK_SIZE = 2;
const FOUR_BYTE_BLOCK_SIZE = 4;
const SINGLE_BLOCK_COUNT = 1;
const TWO_BLOCK_COUNT = 2;
const SINGLE_BLOCK_OFFSET = 1;
const TWO_BLOCK_SKIP = 2;
const TWO_BYTE_STREAM_BYTES = 2;
const TWO_BYTE_SKIP = 2;
const NO_BYTE_OFFSET = 0;
const TWO_BLOCK_MAX_BYTES = 8;
const TWO_BLOCK_SEEK_BYTES = 4;
const TWO_BLOCK_SKIP_BYTES = 8;
const LIMITED_MAX_BYTES = 4;
const LIMITED_COPY_BYTES = 4;
const UNBOUNDED_STREAM_BYTES = 3;
const SINGLE_BYTE_BUDGET = 1;
const SKIPPED_COPY_BYTES = 3;
const TWO_RECORD_COUNT = 2;
const EMPTY_COPY_BYTES = 0;
const EMPTY_RECORD_COUNT = 0;

/** Expected metadata for two-byte stdin streams. */
const STDIN_METADATA = {
  blockSize: TWO_BYTE_BLOCK_SIZE,
  bytes: TWO_BYTE_STREAM_BYTES,
  records: SINGLE_BLOCK_COUNT,
};

const DEFAULT_BLOCK_SIZE = 512;

it('calculates dd budgets with defaults and explicit options', (): void => {
  const calculator = new ParseDdCount();
  expect(calculator.budget({}, FOUR_BYTE_BLOCK_SIZE)).toEqual({
    maxBytes: Number.POSITIVE_INFINITY,
    seekBytes: NO_BYTE_OFFSET,
    skipBytes: NO_BYTE_OFFSET,
  });
  expect(calculator.budget({
    count: TWO_BLOCK_COUNT,
    seek: SINGLE_BLOCK_OFFSET,
    skip: TWO_BLOCK_SKIP,
  }, FOUR_BYTE_BLOCK_SIZE)).toEqual({
    maxBytes: TWO_BLOCK_MAX_BYTES,
    seekBytes: TWO_BLOCK_SEEK_BYTES,
    skipBytes: TWO_BLOCK_SKIP_BYTES,
  });
});

it('copies with skip and max limits', async (): Promise<void> => {
  const copier = new CopyDdData();
  const limited = await copier.copy(
    textToolSupport.streamChunks([Buffer.from('ab'), Buffer.from('cdefgh')]),
    {
      maxBytes: LIMITED_MAX_BYTES,
      seekBytes: NO_BYTE_OFFSET,
      skipBytes: TWO_BYTE_SKIP,
    },
    new AbortController().signal,
  );
  expect(limited.copied).toBe(LIMITED_COPY_BYTES);
  expect(limited.chunks.map((chunk: Buf): string => chunk.toString()).join('')).toBe('cdef');
});

it('copies unbounded data and aborts on a cancelled signal', async (): Promise<void> => {
  const copier = new CopyDdData();
  const unbounded = await copier.copy(
    textToolSupport.streamChunks([Buffer.from('xyz')]),
    {
      maxBytes: Number.POSITIVE_INFINITY,
      seekBytes: NO_BYTE_OFFSET,
      skipBytes: NO_BYTE_OFFSET,
    },
    new AbortController().signal,
  );
  expect(unbounded.copied).toBe(UNBOUNDED_STREAM_BYTES);
  await expect(copier.copy(
    textToolSupport.streamChunks([Buffer.from('a')]),
    {
      maxBytes: SINGLE_BYTE_BUDGET,
      seekBytes: NO_BYTE_OFFSET,
      skipBytes: NO_BYTE_OFFSET,
    },
    AbortSignal.abort(),
  )).rejects.toMatchObject({ code: 'interrupted' });
});

it('copies stdin to stdout with seek padding', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const result = await ddSupport.runStdin(ctx, {
      blockSize: TWO_BYTE_BLOCK_SIZE,
      count: SINGLE_BLOCK_COUNT,
      seek: SINGLE_BLOCK_OFFSET,
      skip: SINGLE_BLOCK_OFFSET,
    }, 'abcdef');
    expect(result.stdout.equals(
      Buffer.concat([Buffer.alloc(TWO_BYTE_BLOCK_SIZE), Buffer.from('cd')]),
    )).toBe(true);
    expect(result.metadata).toEqual(STDIN_METADATA);
  });
});

it('copies stdin without seek padding', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const plain = await ddSupport.runStdin(
      ctx,
      { blockSize: TWO_BYTE_BLOCK_SIZE },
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
      blockSize: TWO_BYTE_BLOCK_SIZE,
      input: 'in.txt',
      output: 'out.txt',
      skip: SINGLE_BLOCK_OFFSET,
      status: true,
    });
    expect(textToolSupport.text(status)).toBe('2+0 records in\n2+0 records out\n3 bytes copied\n');
    expect(status.metadata).toEqual({
      blockSize: TWO_BYTE_BLOCK_SIZE,
      bytes: SKIPPED_COPY_BYTES,
      records: TWO_RECORD_COUNT,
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
      blockSize: TWO_BYTE_BLOCK_SIZE,
      count: SINGLE_BLOCK_COUNT,
      input: 'in.txt',
      output: 'seek.txt',
      seek: SINGLE_BLOCK_OFFSET,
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
      bytes: EMPTY_COPY_BYTES,
      records: EMPTY_RECORD_COUNT,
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
