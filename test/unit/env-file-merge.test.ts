import * as path from 'node:path';
import {
  capture,
  expectFirstFileError,
  makeDir,
  register,
  source,
  tempFiles,
  type TestRow,
} from './env-file-support.js';
import { describe, expect } from 'vitest';
import {
  magic0,
  magic1,
  magic2,
  magic4,
} from '../magic-numbers.js';
import {
  namedKey114,
  namedKey23,
  namedKey26,
  namedKey27,
  namedKey56,
} from '../named-keys.js';
import { loadEnvFiles } from '../../src/core/env-file.js';
import { stringOf } from '../values.js';

const ROWS: readonly TestRow[] = [
  [
    'returns no entries for no files',
    async (): Promise<void> => {
      expect(await loadEnvFiles([], magic4)).toEqual({});
    },
  ],
  [
    'merges files in configured order with later files winning',
    async (): Promise<void> => {
      const files: string[] = await tempFiles([
        ['first.env', 'A=one\nB=first\nKEEP=yes\n'],
        ['second.env', 'B=second\nC=three\n'],
      ]);
      const first: string = stringOf(files[magic0], 'first');
      const second: string = stringOf(files[magic1], 'second');
      expect(await loadEnvFiles([source(first, magic0), source(second, magic1)], magic2)).toEqual({
        [namedKey23]: 'one',
        [namedKey26]: 'second',
        [namedKey27]: 'three',
        [namedKey56]: 'yes',
      });
    },
  ],
  [
    "reports the first configured file's error",
    async (): Promise<void> => {
      const dir: string = await makeDir();
      const error: Error | undefined = await capture(
        async (): Promise<Record<string, string>> => await loadEnvFiles(
          [source(path.join(dir, 'first.env'), magic0), source(path.join(dir, 'second.env'), magic1)],
          magic2,
        ),
      );
      expectFirstFileError(error?.message ?? '');
    },
  ],
  [
    'keeps an original configured index in the error label',
    async (): Promise<void> => {
      const dir: string = await makeDir();
      await expect(loadEnvFiles([source(path.join(dir, 'missing.env'), magic2)], magic2)).rejects.toThrow(
        /^commandEnvFiles\[2\] \(/u,
      );
    },
  ],
  [
    'stops on an already aborted signal',
    async (): Promise<void> => {
      const file: string = stringOf((await tempFiles([['.env', 'A=one\n']]))[magic0], 'file');
      await expect(loadEnvFiles(
        [source(file, magic0)],
        magic4,
        AbortSignal.abort(),
      )).rejects.toMatchObject({
        code: 'interrupted',
      });
    },
  ],
];

describe(namedKey114, (): void => register(ROWS));
