import {
  capture,
  fakeReader,
  row,
} from './env-file-support.js';
import { MAX_ENV_FILE_BYTES, readEnvFileBytes } from '../../src/core/env-file.js';
import {
  NUMBER_65,
  ONE,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';
import { OCTAL_020000 } from '../../src/core/numbers-base.js';

const readChunks = async (data: DeepReadonly<Buffer>): Promise<Buffer> => await readEnvFileBytes(
  fakeReader(data, OCTAL_020000),
  MAX_ENV_FILE_BYTES,
  'label',
);

defineSuite('bounded env file read', [
  row('accepts exactly the cap, reads in chunks, and stops at EOF', async (): Promise<void> => {
    expect((await readChunks(Buffer.alloc(MAX_ENV_FILE_BYTES, NUMBER_65))).length).toBe(MAX_ENV_FILE_BYTES);
    expect((await readEnvFileBytes(
      fakeReader(Buffer.alloc(ZERO)),
      MAX_ENV_FILE_BYTES,
      'label',
    )).length).toBe(ZERO);
  }),
  row('rejects a reader that yields one byte over the cap', async (): Promise<void> => {
    const data: Buffer<ArrayBuffer> = Buffer.alloc(MAX_ENV_FILE_BYTES + ONE, NUMBER_65);
    const error: Error | undefined = await capture(async (): Promise<Buffer> => await readChunks(data));
    expect(error).toMatchObject({ code: 'invalid' });
    expect(error?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
  }),
]);
