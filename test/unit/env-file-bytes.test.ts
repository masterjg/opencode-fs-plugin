import {
  capture,
  fakeReader,
  register,
  type TestRow,
} from './env-file-support.js';
import { describe, expect } from 'vitest';
import {
  magic0,
  magic0x41,
  magic1,
  magic8192,
} from '../magic-numbers.js';
import {
  MAX_ENV_FILE_BYTES,
  readEnvFileBytes,
} from '../../src/core/env-file.js';
import { namedKey79 } from '../named-keys.js';

const ROWS: readonly TestRow[] = [
  [
    'accepts exactly the cap, reads in chunks, and stops at EOF',
    async (): Promise<void> => {
      expect(
        (
          await readEnvFileBytes(
            fakeReader(Buffer.alloc(MAX_ENV_FILE_BYTES, magic0x41), magic8192),
            MAX_ENV_FILE_BYTES,
            'label',
          )
        ).length,
      ).toBe(MAX_ENV_FILE_BYTES);
      expect((await readEnvFileBytes(
        fakeReader(Buffer.alloc(magic0)),
        MAX_ENV_FILE_BYTES,
        'label',
      )).length).toBe(
        magic0,
      );
    },
  ],
  [
    'rejects a reader that yields one byte over the cap',
    async (): Promise<void> => {
      const data: Buffer<ArrayBuffer> = Buffer.alloc(MAX_ENV_FILE_BYTES + magic1, magic0x41);
      const invalid: Error | undefined = await capture(
        async (): Promise<Buffer> => await readEnvFileBytes(
          fakeReader(data, magic8192),
          MAX_ENV_FILE_BYTES,
          'label',
        ),
      );
      const oversized: Error | undefined = await capture(
        async (): Promise<Buffer> => await readEnvFileBytes(
          fakeReader(data, magic8192),
          MAX_ENV_FILE_BYTES,
          'label',
        ),
      );
      expect(invalid).toMatchObject({ code: 'invalid' });
      expect(oversized?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
    },
  ],
];

describe(namedKey79, (): void => register(ROWS));
