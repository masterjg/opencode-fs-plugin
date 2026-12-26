import * as path from 'node:path';
import { expect, it } from 'vitest';
import { chunkStream } from '../../../support/chunk-stream.js';
import { DefaultErrorNormalizer } from '../../../../src/core/support/errors/default-error-normalizer.js';
import { FileStreamWriter } from '../../../../src/core/runtime/stream/file-stream-writer.js';
import { TestRuntime } from '../../../support/test-runtime.js';

it('writes buffers and async streams with overwrite and append modes', async (): Promise<void> => {
  const runtime = new TestRuntime();
  const writer = new FileStreamWriter(runtime, new DefaultErrorNormalizer());
  try {
    const root: string = await runtime.createTempRoot('fs-writer-');
    const file: string = path.join(root, 'out.txt');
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
    const missing: string = path.join(
      root,
      'missing',
      'out.txt',
    );
    await expect(writer.writeAll(missing, Buffer.from('x'))).rejects.toMatchObject({ code: 'not-found' });
  } finally {
    await runtime.dispose();
  }
});
