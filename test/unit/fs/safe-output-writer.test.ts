import * as path from 'node:path';
import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { outputWriterSupport } from '@support/fs/output-writer-support.js';
import { RecursiveCompleteBufferWriter } from '@/core/fs/output/recursive-complete-buffer-writer.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const MODE_600 = 0o600;
const MODE_MASK = 0o1000;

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
    expect((stats.mode % MODE_MASK).toString(EIGHT)).toBe('600');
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
      const recorded = outputWriterSupport.recordingChunkWriter([TWO, THREE]);
      const complete = new RecursiveCompleteBufferWriter({
        chunks: recorded.writer,
        signalChecker: fixture.signalChecker,
      });
      await complete.write(handle, Buffer.from('abcdef'));
      expect(recorded.offsets).toEqual([
        ZERO,
        TWO,
        ZERO + TWO + THREE,
      ]);
      const empty = outputWriterSupport.recordingChunkWriter([TWO]);
      const emptyComplete = new RecursiveCompleteBufferWriter({
        chunks: empty.writer,
        signalChecker: fixture.signalChecker,
      });
      await emptyComplete.write(handle, Buffer.alloc(ZERO));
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
        ZERO,
      );
      const second: number = await fixture.chunks.write(
        handle,
        Buffer.from('de'),
        ZERO,
        ZERO,
      );
      expect(first).toBe(THREE);
      expect(second).toBe(TWO);
    } finally {
      await handle.close();
    }
  });
});
