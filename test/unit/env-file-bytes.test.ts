import {
  capture,
  fakeReader,
  row,
} from './env-file-support.js';
import {
  MAX_ENV_FILE_BYTES,
  readEnvFileBytes,
} from '../../src/core/env-file.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { namedKey79 } from '../named-keys.js';

const readChunks = async (data: DeepReadonly<Buffer>): Promise<Buffer> => await readEnvFileBytes(
  fakeReader(data, mv('magic8192')),
  MAX_ENV_FILE_BYTES,
  'label',
);

defineSuite(namedKey79, [
  row('accepts exactly the cap, reads in chunks, and stops at EOF', async (): Promise<void> => {
    expect((await readChunks(Buffer.alloc(MAX_ENV_FILE_BYTES, mv('magic0x41')))).length).toBe(MAX_ENV_FILE_BYTES);
    expect((await readEnvFileBytes(
      fakeReader(Buffer.alloc(mv('magic0'))),
      MAX_ENV_FILE_BYTES,
      'label',
    )).length).toBe(mv('magic0'));
  }),
  row('rejects a reader that yields one byte over the cap', async (): Promise<void> => {
    const data: Buffer<ArrayBuffer> = Buffer.alloc(MAX_ENV_FILE_BYTES + mv('magic1'), mv('magic0x41'));
    const error: Error | undefined = await capture(async (): Promise<Buffer> => await readChunks(data));
    expect(error).toMatchObject({ code: 'invalid' });
    expect(error?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
  }),
]);
