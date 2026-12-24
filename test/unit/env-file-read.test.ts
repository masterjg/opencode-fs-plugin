import * as path from 'node:path';
import {
  capture,
  envMap,
  expectLoadError,
  makeDir,
  row,
  socketFile,
  symlinkFixture,
  tempFile,
  type TestRow,
} from './env-file-support.js';
import { loadEnvFile, MAX_ENV_FILE_BYTES } from '../../src/core/env-file.js';
import {
  ONE,
  SIXTEEN,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { defineSuite } from './format-row-types.js';
import { expect } from 'vitest';

const ROWS: readonly TestRow[] = [
  row('reads a regular file and strips a BOM', async (): Promise<void> => {
    const file: string = await tempFile('\uFEFFA=one\r\nB=two\r\n');
    expect(await loadEnvFile(file, 'label')).toEqual(envMap(['A', 'one'], ['B', 'two']));
  }),
  row('follows a configuration symlink at its real target', async (): Promise<void> => {
    const link: string = await symlinkFixture(
      'target',
      '.env',
      'A=linked\n',
    );
    expect(await loadEnvFile(link, 'label')).toEqual(envMap(['A', 'linked']));
  }),
  row('reports a missing file and a dangling symlink as not found', async (): Promise<void> => {
    await expectLoadError(path.join(await makeDir(), 'missing.env'), 'not-found');
    await expectLoadError(await symlinkFixture('dangling', 'dangling.env'), 'not-found');
  }),
  row('reports a symlink loop as an access failure', async (): Promise<void> => {
    await expectLoadError(await symlinkFixture('loop', 'a.env'), 'access');
  }),
  row('refuses directories and devices instead of hanging', async (): Promise<void> => {
    await expectLoadError(await makeDir(), 'not-file');
    await expectLoadError('/dev/null', 'not-file');
  }),
  row('refuses a socket file without hanging', async (): Promise<void> => {
    await expectLoadError(await socketFile(), 'access');
  }),
  row('reports an unreadable file as an access failure', async (): Promise<void> => {
    if (process.getuid?.() !== ZERO) {
      await expectLoadError(await tempFile(
        'A=one\n',
        '.env',
        ZERO,
      ), 'access');
    }
  }),
  row('accepts a file exactly at the cap and rejects one byte over', async (): Promise<void> => {
    const exact: string = await tempFile(`A=${'x'.repeat(MAX_ENV_FILE_BYTES - TWO)}`, 'exact.env');
    const over: string = await tempFile(`A=${'x'.repeat(MAX_ENV_FILE_BYTES - ONE)}`, 'over.env');
    expect((await loadEnvFile(exact, 'label')).A).toHaveLength(MAX_ENV_FILE_BYTES - TWO);
    const error: Error | undefined = await capture(
      async (): Promise<Record<string, string>> => await loadEnvFile(over, 'label'),
    );
    expect(error?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
  }),
  row('rejects invalid UTF-8', async (): Promise<void> => {
    const hex: readonly string[] = '41 3d ff fe 0a'.split(' ');
    const binary: Buffer = Buffer.from(hex.map((value: string): number => Number.parseInt(value, SIXTEEN)));
    await expectLoadError(await tempFile(binary, 'binary.env'), 'invalid');
  }),
  row('keeps the label and line in a parse error', async (): Promise<void> => {
    const file: string = await tempFile('A=one\nBROKEN\n');
    const error: Error | undefined = await capture(
      async (): Promise<Record<string, string>> => await loadEnvFile(file, 'custom-label'),
    );
    expect(error?.message).toMatch(/custom-label: line 2: expected KEY=VALUE/u);
  }),
];

defineSuite('env file loading', ROWS);
