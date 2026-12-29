import { expect, it } from 'vitest';
import { chunkStream } from '@support/chunk-stream.js';
import { streamSupport } from '@support/runtime/stream-support.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

it('writes buffers and async streams with overwrite and append modes', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const writer = streamSupport.makeWriter(runtime);

    const { file, missing } = await streamSupport.seedWriterFile(runtime);
    await writer.writeAll(file, Buffer.from('abc'));
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('abc');
    await writer.writeAll(
      file,
      chunkStream([Buffer.from('d'), Buffer.from('e')]),
      true,
    );
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('abcde');
    await writer.writeAll(file, chunkStream([Buffer.from('x')]));
    expect(await runtime.fs.readFile(file, 'utf8')).toBe('x');
    await expect(writer.writeAll(missing, Buffer.from('x'))).rejects.toMatchObject({ code: 'not-found' });
  });
});
