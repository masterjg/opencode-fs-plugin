import * as path from 'node:path';
import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { NumberRadices } from '@/core/support/number-radices.js';
import { outputWriterSupport } from '@support/fs/output-writer-support.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const ABC_BYTE_COUNT = 3;
const DE_BYTE_COUNT = 2;
const FIRST_PARTIAL_WRITE_BYTES = 2;
const MODE_600 = 0o600;
const PERMISSION_BITS_MODULUS = 0o1000;
const SECOND_PARTIAL_WRITE_BYTES = 3;
const CHUNK_SIZES: readonly number[] = [FIRST_PARTIAL_WRITE_BYTES, SECOND_PARTIAL_WRITE_BYTES];
const EXPECTED_OFFSETS: readonly number[] = [
  SequenceIndexes.first,
  FIRST_PARTIAL_WRITE_BYTES,
  FIRST_PARTIAL_WRITE_BYTES + SECOND_PARTIAL_WRITE_BYTES,
];
const SINGLE_CHUNK_SIZES: readonly number[] = [FIRST_PARTIAL_WRITE_BYTES];

it('bounds, opens, and writes buffers with final modes', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    const full: string = path.join(fixture.root, 'out.txt');
    expect(fixture.writer.boundary(full)).toBe(fixture.root);
    const handle = await fixture.writer.open(full, false);
    await handle.close();
    await fixture.writer.write(
      full,
      Buffer.from('hello'),
      { finalMode: MODE_600 },
    );
    expect(await fixture.runtime.fs.readFile(full, 'utf8')).toBe('hello');
    const stats = await fixture.runtime.fs.stat(full);
    expect((stats.mode % PERMISSION_BITS_MODULUS).toString(NumberRadices.octal)).toBe('600');
  });
});

it('appends, truncates, and writes async stream chunks', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    const full: string = path.join(fixture.root, 'stream.txt');
    await fixture.writer.write(full, Buffer.from('one'));
    await fixture.writer.write(
      full,
      Buffer.from('two'),
      { append: true },
    );
    expect(await fixture.runtime.fs.readFile(full, 'utf8')).toBe('onetwo');
    await fixture.writer.write(
      full,
      chunkStream(['three', 'four'].map((part: string): Buffer => Buffer.from(part))),
    );
    expect(await fixture.runtime.fs.readFile(full, 'utf8')).toBe('threefour');
    await fixture.writer.write(full, Buffer.from('reset'));
    expect(await fixture.runtime.fs.readFile(full, 'utf8')).toBe('reset');
  });
});

it('checks aborts before opening and rejects raw stream failures', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    const full: string = path.join(fixture.root, 'failed.txt');
    await expect(fixture.writer.write(full, Buffer.from('x'), {
      signal: AbortSignal.abort(),
    })).rejects.toMatchObject({ code: 'interrupted' });
    const missing: string = path.join(
      fixture.root,
      'missing',
      'out.txt',
    );
    await expect(fixture.writer.write(missing, Buffer.from('x')))
      .rejects.toMatchObject({ code: 'not-found' });
    await expect(fixture.writer.write(
      full,
      outputWriterSupport.failingStream('raw stream'),
    )).rejects.toMatchObject({ code: 'io', message: 'raw stream' });
  });
});

it('caches output target resolvers per sandbox', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    const first = await fixture.writer.resolve(fixture.sandbox, 'first.txt');
    const second = await fixture.writer.resolve(fixture.sandbox, 'second.txt');
    expect(first.full).toBe(path.join(fixture.root, 'first.txt'));
    expect(second.full).toBe(path.join(fixture.root, 'second.txt'));
  });
});

it('recurses across partial chunk writes and skips empty buffers', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    await outputWriterSupport.withOpenHandle(fixture, 'probe', async (handle): Promise<void> => {
      const recorded = outputWriterSupport.recordingChunkWriter(CHUNK_SIZES);
      const complete = new RecursiveCompleteBufferWriter({
        chunks: recorded.writer,
        signalChecker: fixture.signalChecker,
      });
      await complete.write(handle, Buffer.from('abcdef'));
      expect(recorded.offsets).toEqual(EXPECTED_OFFSETS);
      const empty = outputWriterSupport.recordingChunkWriter(SINGLE_CHUNK_SIZES);
      const emptyComplete = new RecursiveCompleteBufferWriter({
        chunks: empty.writer,
        signalChecker: fixture.signalChecker,
      });
      await emptyComplete.write(handle, Buffer.alloc(CollectionSizes.empty));
      expect(empty.offsets).toEqual([]);
    });
  });
});

it('rejects aborted recursive writes', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    await outputWriterSupport.withOpenHandle(fixture, 'probe', async (handle): Promise<void> => {
      await expect(fixture.completeWriter.write(
        handle,
        Buffer.from('abc'),
        NO_VALUE,
        AbortSignal.abort(),
      )).rejects.toMatchObject({ code: 'interrupted' });
    });
  });
});

it('detects zero-byte writes', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    const handle = await fixture.writer.open(path.join(fixture.root, 'chunks.txt'));
    try {
      await expect(fixture.chunks.write(
        handle,
        Buffer.from('x'),
        NO_VALUE,
        Buffer.from('x').length,
      )).rejects.toMatchObject({
        code: 'io',
        message: 'Short write: no bytes written.',
      });
    } finally {
      await handle.close();
    }
  });
});

it('supports positional chunks', async (): Promise<void> => {
  await outputWriterSupport.withOutputWriter(async (fixture): Promise<void> => {
    const handle = await fixture.writer.open(path.join(fixture.root, 'positioned.txt'));
    try {
      const first: number = await fixture.chunks.write(
        handle,
        Buffer.from('abc'),
        NO_VALUE,
        SequenceIndexes.first,
      );
      const second: number = await fixture.chunks.write(
        handle,
        Buffer.from('de'),
        SequenceIndexes.first,
        SequenceIndexes.first,
      );
      expect(first).toBe(ABC_BYTE_COUNT);
      expect(second).toBe(DE_BYTE_COUNT);
    } finally {
      await handle.close();
    }
  });
});
