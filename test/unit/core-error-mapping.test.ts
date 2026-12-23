import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  aroundEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  aroundFaults,
  type Case,
  failStatusRemoval,
  fixture,
  inject,
  ok,
  rejectAs,
  scratch,
  settledJob,
  withJobs,
} from './core-error-mapping-support.js';
import { chmodDirectoryNoFollow, resolveArchiveTarget } from '../../src/core/safe-output.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import { loadEnvFile, loadEnvFiles } from '../../src/core/env-file.js';
import {
  magic0,
  magic0o000,
  magic0o700,
  magic0o755,
  magic1,
  magic1000,
  magic2,
  magic200,
  magic3,
  magic50,
  magic60000,
} from '../magic-numbers.js';
import { type ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import { copyTree } from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Fault } from './fault-proxy.js';
import type { RenderedResult } from '../../src/core/format.js';

type FsModule = typeof fs;
type CaseFn = () => Promise<void>;

vi.mock('node:fs/promises', async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const { wrapFs } = await import('./fault-proxy.js');
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
});

aroundEach(aroundFaults);

const envFile = async (): Promise<string> => await fixture(await scratch(), ['.env', 'A=1\n']);
const sourceFixture = async (): Promise<{ destination: string; source: string }> => {
  const root: string = await scratch();
  const source: string = await fixture(root, ['source.txt', 's']);
  return { destination: path.join(root, 'destination.txt'), source };
};
const sandboxFixture = async (): Promise<{ root: string; sandbox: Sandbox }> => {
  const root: string = await scratch();
  const sandbox: Sandbox = await Sandbox.create(root);
  const built: { root: string; sandbox: Sandbox } = { root, sandbox };
  return built;
};
const rejectFault = async (
  fault: DeepReadonly<Fault>,
  match: DeepReadonly<Record<string, unknown>>,
  run: () => Promise<unknown>,
): Promise<void> =>
  await rejectAs({
    fault,
    match,
    run,
  });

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
  const fixturePair = await sourceFixture();
  const { destination, source } = fixturePair;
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

const finalStatusWriteCase: CaseFn = async () => {
  await withJobs({
    body: async (manager: DeepReadonly<JobManager>, dir: string): Promise<void> => {
      const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
      const job: JobStatus = await manager.start('cp', async (): Promise<RenderedResult> => await gate.promise);
      inject({
        code: 'EACCES',
        op: 'writeFile',
        path: dir,
      });
      gate.resolve(ok);
      const waited: JobWait = await manager.wait(job.id, magic1000);
      expect(waited.status.state).toBe('completed');
      expect(waited.result).toEqual(ok);
    },
    options: {},
  });
};

const retainedCleanupCase = async function retainedCleanupCase(): Promise<void> {
  await withJobs({
    body: async (manager: DeepReadonly<JobManager>): Promise<void> => {
      const first: JobStatus = await settledJob({ manager, tool: 'cp' });
      failStatusRemoval(first);
      const second: JobStatus = await manager.start('stat', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      expect(manager.list().map((job: JobStatus): string => job.id)).toEqual([second.id]);
      await manager.wait(second.id, magic1000);
    },
    options: { retainedLimit: magic1, ttlMs: magic60000 },
  });
};

const ttlBody = async (manager: DeepReadonly<JobManager>): Promise<void> => {
  const job: JobStatus = await settledJob({ manager, tool: 'stat' });
  failStatusRemoval(job);
  await new Promise<void>((resolve: () => void): void => {
    setTimeout(resolve, magic200);
  });
  expect(manager.list()).toEqual([]);
};

const ttlCleanupCase = async (): Promise<void> => {
  await withJobs({ body: ttlBody, options: { ttlMs: magic50 } });
};

const errnoCase: CaseFn = async () => {
  const { root, sandbox } = await sandboxFixture();
  const locked: string = path.join(root, 'locked');
  await fs.mkdir(locked);
  await fs.chmod(locked, magic0o000);
  try {
    await expect(resolveArchiveTarget(
      sandbox,
      root,
      'locked/target',
      'file',
    )).rejects.toMatchObject({
      code: 'access',
    });
  } finally {
    await fs.chmod(locked, magic0o700);
  }
};

const caseRows: readonly (readonly [string, CaseFn])[] = [
  ['reports an env file that vanishes after resolution', envVanishCase],
  ['wraps a raw read failure from an opened env file', envRawReadCase],
  ['counts a clobber race as a no-clobber skip', clobberRaceCase],
  ['maps a preserved-metadata write failure', preserveFailureCase],
  ['falls back to numeric ids when the id tables are unreadable', idFallbackCase],
  ['refuses the chmod fallback when the target is not a directory', chmodNotDirectoryCase],
  ['maps a chmod-fallback failure', chmodFallbackFailureCase],
  ['maps a readlink failure while resolving a link', linkReadCase],
  ['maps a canonicalization failure for an existing target', realpathFailureCase],
  ['keeps the job result when the final status write fails', finalStatusWriteCase],
  ['survives a retained status-file cleanup failure', retainedCleanupCase],
  ['survives a cleanup-TTL status-file failure', ttlCleanupCase],
];
const injectedCases: readonly Case[] = caseRows.map(([name, check]: readonly [string, CaseFn]): Case => ({
  check,
  name,
}));

describe('injected filesystem faults', (): void => {
  for (const { name, check } of injectedCases) {
    it(name, check);
  }
});
describe('real errno mapping', (): void => {
  it('maps an unreadable archive target to an access error', async (): Promise<void> => await errnoCase());
});
