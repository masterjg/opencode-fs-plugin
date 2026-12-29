import { expect, it } from 'vitest';
import { InputByteReader as ArchiveInputByteReader } from '@/core/archive/members/input-byte-reader.js';
import { chunkStream } from '@support/chunk-stream.js';

const NUMERIC_ARCHIVE_INPUT = 1;

it('reads inline and streamed archive input bytes', async (): Promise<void> => {
  const reader = new ArchiveInputByteReader();
  expect((await reader.read({ input: 'text' }, {})).toString()).toBe('text');
  expect((await reader.read({ input: 'ignored' }, {
    stdin: chunkStream([Buffer.from('stdin')]),
  })).toString()).toBe('stdin');
  await expect(reader.read({}, {})).rejects.toMatchObject({ code: 'invalid' });
  await expect(reader.read({ input: NUMERIC_ARCHIVE_INPUT }, {})).rejects.toMatchObject({ code: 'invalid' });
});
