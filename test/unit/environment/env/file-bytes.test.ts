import { expect, it } from 'vitest';
import { BoundedEnvFileBytesReader } from '@/core/environment/env-file/bounded-env-file-bytes-reader.js';
import { envFileReaderSupport } from '@support/environment/env-file-reader-support.js';
import { MAX_ENV_FILE_BYTES } from '@/core/environment/env-file/max-env-file-bytes.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const reader = new BoundedEnvFileBytesReader();

it('reads empty and chunked content within the byte cap', async (): Promise<void> => {
  expect(await reader.read(
    envFileReaderSupport.fakeReader(Buffer.alloc(ZERO)),
    MAX_ENV_FILE_BYTES,
    'label',
  )).toEqual(Buffer.alloc(ZERO));
  const exact: Buffer = Buffer.alloc(MAX_ENV_FILE_BYTES, 'a');
  const data: Buffer = await reader.read(
    envFileReaderSupport.fakeReader(exact, MAX_ENV_FILE_BYTES),
    MAX_ENV_FILE_BYTES,
    'label',
  );
  expect(data.equals(exact)).toBe(true);
  const small: Buffer = Buffer.from('abc');
  const chunked: Buffer = await reader.read(
    envFileReaderSupport.fakeReader(small, TWO),
    MAX_ENV_FILE_BYTES,
    'label',
  );
  expect(chunked.toString('utf8')).toBe('abc');
});

it('rejects readers that yield over the byte cap', async (): Promise<void> => {
  const oversized: Buffer = Buffer.alloc(MAX_ENV_FILE_BYTES + ONE, 'a');
  await expect(reader.read(
    envFileReaderSupport.fakeReader(oversized, MAX_ENV_FILE_BYTES),
    MAX_ENV_FILE_BYTES,
    'label',
  )).rejects.toMatchObject({
    code: 'invalid',
    message: `label: env file exceeds ${String(MAX_ENV_FILE_BYTES)} bytes.`,
  });
});
