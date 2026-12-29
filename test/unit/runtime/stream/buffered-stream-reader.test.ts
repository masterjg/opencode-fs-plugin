import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { collectAsync } from '@support/collect-async.js';
import { streamSupport } from '@support/runtime/stream-support.js';
import type { TextLineChunk } from '@/core/runtime/stream/text-line-chunk.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const EXACT_BYTE_LIMIT = 2;

const PARTIAL_BYTE_LIMIT = 3;

const INVALID_CHUNK_VALUE = 1;

it('collects buffer and string chunks with limits', async (): Promise<void> => {
  const reader = streamSupport.makeReader();

  const combined: Buffer = await reader.collect(chunkStream([Buffer.from('ab'), 'cd']));
  expect(combined.toString('utf8')).toBe('abcd');
  const exact: Buffer = await reader.collect(chunkStream(['ab', 'cd']), EXACT_BYTE_LIMIT);
  expect(exact.toString('utf8')).toBe('ab');
  const partial: Buffer = await reader.collect(chunkStream(['ab', 'cd']), PARTIAL_BYTE_LIMIT);
  expect(partial.toString('utf8')).toBe('abc');
  await expect(reader.collect(chunkStream([INVALID_CHUNK_VALUE]))).rejects.toMatchObject({ code: 'io' });
});

it('reads configured files, stdin, and reports missing files', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const reader = streamSupport.makeReader();

    const {
      first,
      missing,
      second,
    } = await streamSupport.seedReaderFiles(runtime);

    const files: AsyncIterable<Buffer> = reader.inputStream([first, second]);
    expect((await reader.collect(files)).toString('utf8')).toBe('onetwo');
    const stdin = chunkStream([Buffer.from('stdin')]);

    const fromStdin: AsyncIterable<Buffer> = reader.inputStream([], stdin);
    expect((await reader.collect(fromStdin)).toString('utf8')).toBe('stdin');
    await expect(reader.collect(reader.inputStream([]))).rejects.toMatchObject({ code: 'invalid' });
    const missingFile: AsyncIterable<Buffer> = reader.inputStream([missing]);
    await expect(reader.collect(missingFile)).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('splits stream chunks into lines including a final unterminated tail', async (): Promise<void> => {
  const reader = streamSupport.makeReader();

  const lines: TextLineChunk[] = await collectAsync(reader.lines(chunkStream([
    Buffer.from('ab'),
    Buffer.from('c\nx\ntail'),
  ])));
  expect(lines).toEqual([
    { newline: true, text: 'abc' },
    { newline: true, text: 'x' },
    { newline: false, text: 'tail' },
  ]);
  expect(await collectAsync(reader.lines(chunkStream([Buffer.from('only\n')])))).toEqual([
    { newline: true, text: 'only' },
  ]);
  expect(await collectAsync(reader.lines(chunkStream([])))).toEqual([]);
});

it('yields a single chunk', async (): Promise<void> => {
  const reader = streamSupport.makeReader();

  const single: Buffer = await reader.collect(reader.singleChunk(Buffer.from('one')));
  expect(single.toString('utf8')).toBe('one');
  const invalid: AsyncIterable<Buffer> = reader.singleChunk(INVALID_CHUNK_VALUE);
  await expect(reader.collect(invalid)).rejects.toMatchObject({ code: 'io' });
});
