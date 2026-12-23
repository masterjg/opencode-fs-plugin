import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  fixture,
  inject,
  scratch,
} from './core-error-mapping-support.js';
import {
  envFile,
  rejectFault,
  sandboxFixture,
  sourceFixture,
} from './core-error-mapping-fixtures.js';
import { expect, vi } from 'vitest';
import { loadEnvFile, loadEnvFiles } from '../../src/core/env-file.js';
import {
  magic0,
  magic0o755,
  magic1,
  magic2,
  magic3,
} from '../magic-numbers.js';
import { chmodDirectoryNoFollow } from '../../src/core/safe-output.js';
import { copyTree } from '../../src/core/fsutil.js';
import type { ResolvedTarget } from '../../src/core/sandbox.js';

type CaseFn = () => Promise<void>;

const envVanishCase: CaseFn = async () => {
  const file: string = await envFile();
  await rejectFault(
    {
      code: 'ENOENT',
      op: 'open',
      path: file,
    },
    { code: 'not-found', message: expect.stringContaining('disappeared while opening') },
    async (): Promise<Record<string, string>> => await loadEnvFile(file, 'env'),
  );
};

const envRawReadCase = async function envRawReadCase(): Promise<void> {
  const file: string = await envFile();
  const handle: {
    close: () => Promise<void>;
    read: () => Promise<never>;
    stat: () => Promise<{ isFile: () => boolean; size: number }>;
  } = {
    close: async (): Promise<void> => await Promise.resolve(),
    read: async (): Promise<never> => {
      await Promise.resolve();
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
    },
    stat: async (): Promise<{ isFile: () => boolean; size: number }> => {
      await Promise.resolve();
      return { isFile: (): boolean => true, size: magic3 };
    },
  };
  await rejectFault(
    {
      op: 'open',
      path: file,
      value: handle,
    },
    { code: 'access' },
    async (): Promise<Record<string, string>> => await loadEnvFiles([{ index: magic2, path: file }], magic1),
  );
};

const clobberRaceCase: CaseFn = async () => {
  const { destination, source } = await sourceFixture();
  let skipped: number = 0;
  inject({
    code: 'EEXIST',
    op: 'copyFile',
    path: destination,
  });
  const copied: number = await copyTree(source, destination, {
    concurrency: magic1,
    noClobber: true,
    onSkip: (): void => {
      skipped += magic1;
    },
  });
  expect([copied, skipped]).toEqual([magic0, magic1]);
};

const preserveFailureCase = async (): Promise<void> => {
  const { destination, source } = await sourceFixture();
  await rejectFault(
    {
      code: 'EPERM',
      op: 'chmod',
      path: destination,
    },
    { code: 'access' },
    async (): Promise<number> => await copyTree(
      source,
      destination,
      { concurrency: magic1, preserve: true },
    ),
  );
};

const idFallbackCase: CaseFn = async () => {
  inject({
    code: 'EACCES',
    op: 'readFile',
    path: '/etc/passwd',
  });
  vi.resetModules();
  const fresh: { lookupUser: (uid: number) => Promise<string>; resolveUid: (value: string) => Promise<number> }
    = await import('../../src/core/fsutil.js');
  expect(await fresh.lookupUser(magic0)).toBe('0');
  inject({
    code: 'EACCES',
    op: 'readFile',
    path: '/etc/passwd',
  });
  await expect(fresh.resolveUid('root')).rejects.toMatchObject({ code: 'invalid' });
};

const chmodNotDirectoryCase: CaseFn = async () => {
  const file: string = await fixture(await scratch(), ['plain.txt', 'x']);
  await rejectFault(
    {
      code: 'EACCES',
      op: 'open',
      path: file,
    },
    { code: 'archive' },
    async (): Promise<void> => await chmodDirectoryNoFollow(file, magic0o755),
  );
};

const chmodFallbackFailureCase: CaseFn = async () => {
  const dir: string = path.join(await scratch(), 'sub');
  await fs.mkdir(dir);
  inject(
    {
      code: 'EACCES',
      op: 'open',
      path: dir,
    },
    {
      code: 'EPERM',
      op: 'chmod',
      path: dir,
    },
  );
  await expect(chmodDirectoryNoFollow(dir, magic0o755)).rejects.toMatchObject({ code: 'access' });
};

const linkReadCase = async (): Promise<void> => {
  const { root, sandbox } = await sandboxFixture();
  const target: string = await fixture(root, ['target.txt', 'x']);
  const link: string = path.join(root, 'link');
  await fs.symlink(target, link);
  await rejectFault(
    {
      code: 'EACCES',
      op: 'readlink',
      path: link,
    },
    { code: 'access' },
    async (): Promise<ResolvedTarget> => await sandbox.resolveForWrite('link'),
  );
};

const realpathFailureCase: CaseFn = async () => {
  const parts = await sandboxFixture();
  const file: string = await fixture(parts.root, ['plain.txt', 'x']);
  await rejectFault(
    {
      code: 'EACCES',
      op: 'realpath',
      path: file,
    },
    { code: 'access' },
    async (): Promise<ResolvedTarget> => await parts.sandbox.resolveForWrite('plain.txt'),
  );
};

const rows: readonly (readonly [string, CaseFn])[] = [
  ['reports an env file that vanishes after resolution', envVanishCase],
  ['wraps a raw read failure from an opened env file', envRawReadCase],
  ['counts a clobber race as a no-clobber skip', clobberRaceCase],
  ['maps a preserved-metadata write failure', preserveFailureCase],
  ['falls back to numeric ids when the id tables are unreadable', idFallbackCase],
  ['refuses the chmod fallback when the target is not a directory', chmodNotDirectoryCase],
  ['maps a chmod-fallback failure', chmodFallbackFailureCase],
  ['maps a readlink failure while resolving a link', linkReadCase],
  ['maps a canonicalization failure for an existing target', realpathFailureCase],
];

export const INJECTED_CASES_A: readonly Case[] = rows.map(([name, check]: readonly [string, CaseFn]): Case => ({
  check,
  name,
}));
