import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  caseRow,
  fixture,
  injectOp,
  scratch,
} from './core-error-mapping-support.js';
import {
  envFile,
  rejectFault,
  rejectOp,
  sandboxFixture,
  sourceFixture,
} from './core-error-mapping-fixtures.js';
import { expect, vi } from 'vitest';
import { loadEnvFile, loadEnvFiles } from '../../src/core/env-file.js';
import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { chmodDirectoryNoFollow } from '../../src/core/safe-output.js';
import { copyTree } from '../../src/core/fsutil.js';
import { OCTAL_755 } from '../../src/core/numbers-base.js';
import type { ResolvedTarget } from '../../src/core/sandbox.js';

const ENV_VANISH_MATCH: Readonly<Record<string, unknown>> = {
  code: 'not-found',
  message: expect.stringContaining('disappeared while opening'),
};

const envReadCase = async (): Promise<void> => {
  const file: string = await envFile();
  const handle = {
    close: async (): Promise<void> => await Promise.resolve(),
    read: async (): Promise<never> => {
      await Promise.resolve();
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
    },
    stat: async (): Promise<{ isFile: () => boolean; size: number }> => await Promise.resolve({
      isFile: (): boolean => true,
      size: THREE,
    }),
  };
  await rejectFault(
    { ...{ op: 'open', path: file }, ...{ value: handle } },
    { code: 'access' },
    async (): Promise<Record<string, string>> => await loadEnvFiles(
      [{ index: TWO, path: file }],
      ONE,
    ),
  );
};

export const INJECTED_CASES_A: readonly Case[] = [
  caseRow('reports an env file that vanishes after resolution', async () => {
    const [file = '']: readonly string[] = await Promise.all([envFile()]);
    await rejectOp(
      async (): Promise<Record<string, string>> => await loadEnvFile(file, 'env'),
      'open',
      file,
      'ENOENT',
      ENV_VANISH_MATCH,
    );
  }),
  caseRow('wraps a raw read failure from an opened env file', envReadCase),
  caseRow('counts a clobber race as a no-clobber skip', async () => {
    const pair: { destination: string; source: string } = await sourceFixture();
    let skipped: number = 0;
    injectOp(
      'copyFile',
      pair.destination,
      'EEXIST',
    );
    const copied: number = await copyTree(pair.source, pair.destination, {
      concurrency: ONE,
      noClobber: true,
      onSkip: (): void => {
        skipped += ONE;
      },
    });
    expect([copied, skipped]).toEqual([ZERO, ONE]);
  }),
  caseRow('maps a preserved-metadata write failure', async () => {
    const { destination, source } = await sourceFixture();
    await rejectOp(
      async (): Promise<number> => await copyTree(
        source,
        destination,
        { concurrency: ONE, preserve: true },
      ),
      'chmod',
      destination,
      'EPERM',
    );
  }),
  caseRow('falls back to numeric ids when the id tables are unreadable', async () => {
    injectOp('readFile', '/etc/passwd');
    vi.resetModules();
    const fresh: { lookupUser: (uid: number) => Promise<string>; resolveUid: (value: string) => Promise<number> }
      = await import('../../src/core/fsutil.js');
    expect(await fresh.lookupUser(ZERO)).toBe('0');
    injectOp('readFile', '/etc/passwd');
    await expect(fresh.resolveUid('root')).rejects.toMatchObject({ code: 'invalid' });
  }),
  caseRow('refuses the chmod fallback when the target is not a directory', async () => {
    const file: string = await fixture(await scratch(), ['plain.txt', 'x']);
    await rejectOp(
      async (): Promise<void> => await chmodDirectoryNoFollow(file, OCTAL_755),
      'open',
      file,
      'EACCES',
      { code: 'archive' },
    );
  }),
  caseRow('maps a chmod-fallback failure', async () => {
    const dir: string = path.join(await scratch(), 'sub');
    await fs.mkdir(dir);
    injectOp('open', dir);
    injectOp(
      'chmod',
      dir,
      'EPERM',
    );
    await expect(chmodDirectoryNoFollow(dir, OCTAL_755)).rejects.toMatchObject({ code: 'access' });
  }),
  caseRow('maps a readlink failure while resolving a link', async () => {
    const { root, sandbox } = await sandboxFixture();
    const target: string = await fixture(root, ['target.txt', 'x']);
    const link: string = path.join(root, 'link');
    await fs.symlink(target, link);
    await rejectOp(
      async (): Promise<ResolvedTarget> => await sandbox.resolveForWrite('link'),
      'readlink',
      link,
    );
  }),
  caseRow('maps a canonicalization failure for an existing target', async () => {
    const parts = await sandboxFixture();
    const file: string = await fixture(parts.root, ['plain.txt', 'x']);
    await rejectOp(
      async (): Promise<ResolvedTarget> => await parts.sandbox.resolveForWrite('plain.txt'),
      'realpath',
      file,
    );
  }),
];
