import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BufferedStreamReader } from '../../../../src/core/runtime/stream/buffered-stream-reader.js';
import { chunkStream } from '../../../support/chunk-stream.js';
import { collectAsync } from '../../../support/collect-async.js';
import { DefaultErrorNormalizer } from '../../../../src/core/support/errors/default-error-normalizer.js';
import { ONE } from '../../../../src/core/support/numbers/one.js';
import { TestRuntime } from '../../../support/test-runtime.js';
import type { TextLineChunk } from '../../../../src/core/runtime/stream/text-line-chunk.js';

const makeReader = (): BufferedStreamReader => new BufferedStreamReader(new DefaultErrorNormalizer());

it('collects buffer and string chunks with limits', async (): Promise<void> => {
  const reader: BufferedStreamReader = makeReader();
  const combined: Buffer = await reader.collect(chunkStream([Buffer.from('ab'), 'cd']));
  expect(combined.toString('utf8')).toBe('abcd');
  const exact: Buffer = await reader.collect(chunkStream(['ab', 'cd']), ONE + ONE);
  expect(exact.toString('utf8')).toBe('ab');
  const partial: Buffer = await reader.collect(chunkStream(['ab', 'cd']), ONE + ONE + ONE);
  expect(partial.toString('utf8')).toBe('abc');
  await expect(reader.collect(chunkStream([ONE]))).rejects.toMatchObject({ code: 'io' });
});

it('reads configured files, stdin, and reports missing files', async (): Promise<void> => {
  const runtime = new TestRuntime();
  const reader: BufferedStreamReader = makeReader();
  try {
    const root: string = await runtime.createTempRoot('fs-reader-');
    const first: string = path.join(root, 'first.txt');
    const second: string = path.join(root, 'second.txt');
    await runtime.fs.writeFile(first, 'one');
    await runtime.fs.writeFile(second, 'two');
    const files: AsyncIterable<Buffer> = reader.inputStream([first, second]);
    expect((await reader.collect(files)).toString('utf8')).toBe('onetwo');
    const stdin = chunkStream([Buffer.from('stdin')]);
    const fromStdin: AsyncIterable<Buffer> = reader.inputStream([], stdin);
    expect((await reader.collect(fromStdin)).toString('utf8')).toBe('stdin');
    await expect(reader.collect(reader.inputStream([]))).rejects.toMatchObject({ code: 'invalid' });
    const missing: AsyncIterable<Buffer> = reader.inputStream([path.join(root, 'missing.txt')]);
    await expect(reader.collect(missing)).rejects.toMatchObject({ code: 'not-found' });
  } finally {
    await runtime.dispose();
  }
});

it('splits stream chunks into lines including a final unterminated tail', async (): Promise<void> => {
  const reader: BufferedStreamReader = makeReader();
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
  const reader: BufferedStreamReader = makeReader();
  const single: Buffer = await reader.collect(reader.singleChunk(Buffer.from('one')));
  expect(single.toString('utf8')).toBe('one');
  const invalid: AsyncIterable<Buffer> = reader.singleChunk(ONE);
  await expect(reader.collect(invalid)).rejects.toMatchObject({ code: 'io' });
});
