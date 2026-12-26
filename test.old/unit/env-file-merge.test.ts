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
  FOUR,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { stringOf, withProperty } from '../values.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';
import { loadEnvFiles } from '../../src/core/env-file.js';

const ROWS: readonly TestRow[] = [
  row('returns no entries for no files', async (): Promise<void> => {
    expect(await loadEnvFiles([], FOUR)).toEqual({});
  }),
  row('merges files in configured order with later files winning', async (): Promise<void> => {
    const files: string[] = await tempFiles([
      ['first.env', 'A=one\nB=first\nKEEP=yes\n'],
      ['second.env', 'B=second\nC=three\n'],
    ]);
    const merged: Record<string, string> = await loadEnvFiles([
      source(stringOf(files[ZERO], 'first'), ZERO),
      source(stringOf(files[ONE], 'second'), ONE),
    ], TWO);
    const expected: Record<string, string> = {
      ...withProperty('A', 'one'),
      ...withProperty('B', 'second'),
      ...withProperty('C', 'three'),
      ...withProperty('KEEP', 'yes'),
    };
    expect(merged).toEqual(expected);
  }),
  row("reports the first configured file's error", async (): Promise<void> => {
    const dir: string = await makeDir();
    const error: Error | undefined = await capture(async (): Promise<Record<string, string>> => await loadEnvFiles(
      [source(path.join(dir, 'first.env'), ZERO), source(path.join(dir, 'second.env'), ONE)],
      TWO,
    ));
    expectFirstFileError(error?.message ?? '');
  }),
  row('keeps an original configured index in the error label', async (): Promise<void> => {
    const dir: string = await makeDir();
    await expect(loadEnvFiles([source(path.join(dir, 'missing.env'), TWO)], TWO)).rejects.toThrow(
      /^commandEnvFiles\[2\] \(/u,
    );
  }),
  row('stops on an already aborted signal', async (): Promise<void> => {
    const files: string[] = await tempFiles([['.env', 'A=one\n']]);
    await expect(loadEnvFiles(
      [source(stringOf(files[ZERO], 'env'), ZERO)],
      FOUR,
      AbortSignal.abort(),
    )).rejects.toMatchObject({ code: 'interrupted' });
  }),
];

defineSuite('env file merge', ROWS);
