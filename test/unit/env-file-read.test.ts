import * as path from 'node:path';
import {
  capture,
  expectLoadError,
  makeDir,
  register,
  socketFile,
  symlinkFixture,
  tempFiles,
  type TestRow,
} from './env-file-support.js';
import { describe, expect } from 'vitest';
import {
  loadEnvFile,
  MAX_ENV_FILE_BYTES,
} from '../../src/core/env-file.js';
import {
  magic0,
  magic0o000,
  magic0x0a,
  magic0x3d,
  magic0x41,
  magic0xfe,
  magic0xff,
  magic1,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey113,
  namedKey23,
  namedKey26,
} from '../named-keys.js';
import { stringOf } from '../values.js';

const ROWS: readonly TestRow[] = [
  [
    'reads a regular file and strips a BOM',
    async (): Promise<void> => {
      const file: string = stringOf((await tempFiles([['.env', '\uFEFFA=one\r\nB=two\r\n']]))[magic0], 'file');
      expect(await loadEnvFile(file, 'label')).toEqual({ [namedKey23]: 'one', [namedKey26]: 'two' });
    },
  ],
  [
    'follows a configuration symlink at its real target',
    async (): Promise<void> => {
      expect(await loadEnvFile(await symlinkFixture(
        'target',
        '.env',
        'A=linked\n',
      ), 'label')).toEqual({
        [namedKey23]: 'linked',
      });
    },
  ],
  [
    'reports a missing file and a dangling symlink as not found',
    async (): Promise<void> => {
      const dir: string = await makeDir();
      await expectLoadError(path.join(dir, 'missing.env'), 'not-found');
      await expectLoadError(await symlinkFixture('dangling', 'dangling.env'), 'not-found');
    },
  ],
  [
    'reports a symlink loop as an access failure',
    async (): Promise<void> => {
      await expectLoadError(await symlinkFixture('loop', 'a.env'), 'access');
    },
  ],
  [
    'refuses directories and devices instead of hanging',
    async (): Promise<void> => {
      await expectLoadError(await makeDir(), 'not-file');
      await expectLoadError('/dev/null', 'not-file');
    },
  ],
  [
    'refuses a socket file without hanging',
    async (): Promise<void> => {
      await expectLoadError(await socketFile(), 'access');
    },
  ],
  [
    'reports an unreadable file as an access failure',
    async (): Promise<void> => {
      if (process.getuid?.() === magic0) {
        return;
      }
      const file: string = stringOf((await tempFiles([[
        '.env',
        'A=one\n',
        magic0o000,
      ]]))[magic0], 'file');
      await expectLoadError(file, 'access');
    },
  ],
  [
    'accepts a file exactly at the cap and rejects one byte over',
    async (): Promise<void> => {
      const files: string[] = await tempFiles([
        ['exact.env', `A=${'x'.repeat(MAX_ENV_FILE_BYTES - magic2)}`],
        ['over.env', `A=${'x'.repeat(MAX_ENV_FILE_BYTES - magic1)}`],
      ]);
      const exact: string = stringOf(files[magic0], 'exact');
      const over: string = stringOf(files[magic1], 'over');
      expect((await loadEnvFile(exact, 'label')).A).toHaveLength(MAX_ENV_FILE_BYTES - magic2);
      const error: Error | undefined = await capture(
        async (): Promise<Record<string, string>> => await loadEnvFile(over, 'label'),
      );
      expect(error?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
    },
  ],
  [
    'rejects invalid UTF-8',
    async (): Promise<void> => {
      const file: string = stringOf(
        (await tempFiles([['binary.env', Buffer.from([
          magic0x41,
          magic0x3d,
          magic0xff,
          magic0xfe,
          magic0x0a,
        ])]]))[
          magic0
        ],
        'file',
      );
      await expectLoadError(file, 'invalid');
    },
  ],
  [
    'keeps the label and line in a parse error',
    async (): Promise<void> => {
      const file: string = stringOf((await tempFiles([['.env', 'A=one\nBROKEN\n']]))[magic0], 'file');
      const error: Error | undefined = await capture(
        async (): Promise<Record<string, string>> => await loadEnvFile(file, 'custom-label'),
      );
      expect(error?.message).toMatch(/custom-label: line 2: expected KEY=VALUE/u);
    },
  ],
];

describe(namedKey113, (): void => register(ROWS));
