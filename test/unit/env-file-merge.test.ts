import * as path from 'node:path';
import {
  capture,
  expectFirstFileError,
  makeDir,
  row,
  source,
  tempFiles,
  type TestRow,
} from './env-file-support.js';
import {
  namedKey114,
  namedKey23,
  namedKey26,
  namedKey27,
  namedKey56,
} from '../named-keys.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';
import { loadEnvFiles } from '../../src/core/env-file.js';
import { mv } from '../magic-numbers.js';
import { stringOf } from '../values.js';

const ROWS: readonly TestRow[] = [
  row('returns no entries for no files', async (): Promise<void> => {
    expect(await loadEnvFiles([], mv('magic4'))).toEqual({});
  }),
  row('merges files in configured order with later files winning', async (): Promise<void> => {
    const files: string[] = await tempFiles([
      ['first.env', 'A=one\nB=first\nKEEP=yes\n'],
      ['second.env', 'B=second\nC=three\n'],
    ]);
    const merged: Record<string, string> = await loadEnvFiles([
      source(stringOf(files[mv('magic0')], 'first'), mv('magic0')),
      source(stringOf(files[mv('magic1')], 'second'), mv('magic1')),
    ], mv('magic2'));
    const expected: Record<string, string> = {
      [namedKey23]: 'one',
      [namedKey26]: 'second',
      [namedKey27]: 'three',
      [namedKey56]: 'yes',
    };
    expect(merged).toEqual(expected);
  }),
  row("reports the first configured file's error", async (): Promise<void> => {
    const dir: string = await makeDir();
    const error: Error | undefined = await capture(async (): Promise<Record<string, string>> => await loadEnvFiles(
      [source(path.join(dir, 'first.env'), mv('magic0')), source(path.join(dir, 'second.env'), mv('magic1'))],
      mv('magic2'),
    ));
    expectFirstFileError(error?.message ?? '');
  }),
  row('keeps an original configured index in the error label', async (): Promise<void> => {
    const dir: string = await makeDir();
    await expect(loadEnvFiles([source(path.join(dir, 'missing.env'), mv('magic2'))], mv('magic2'))).rejects.toThrow(
      /^commandEnvFiles\[2\] \(/u,
    );
  }),
  row('stops on an already aborted signal', async (): Promise<void> => {
    const files: string[] = await tempFiles([['.env', 'A=one\n']]);
    await expect(loadEnvFiles(
      [source(stringOf(files[mv('magic0')], 'env'), mv('magic0'))],
      mv('magic4'),
      AbortSignal.abort(),
    )).rejects.toMatchObject({ code: 'interrupted' });
  }),
];

defineSuite(namedKey114, ROWS);
