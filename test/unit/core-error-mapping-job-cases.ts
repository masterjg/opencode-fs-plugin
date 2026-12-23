import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  failStatusRemoval,
  inject,
  ok,
  settledJob,
  withJobs,
} from './core-error-mapping-support.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import {
  magic0o000,
  magic0o700,
  magic1,
  magic1000,
  magic200,
  magic50,
  magic60000,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { RenderedResult } from '../../src/core/format.js';
import { resolveArchiveTarget } from '../../src/core/safe-output.js';
import { sandboxFixture } from './core-error-mapping-fixtures.js';

type CaseFn = () => Promise<void>;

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

export const realErrnoCase: CaseFn = errnoCase;

const rows: readonly (readonly [string, CaseFn])[] = [
  ['keeps the job result when the final status write fails', finalStatusWriteCase],
  ['survives a retained status-file cleanup failure', retainedCleanupCase],
  ['survives a cleanup-TTL status-file failure', ttlCleanupCase],
];

export const INJECTED_CASES_B: readonly Case[] = rows.map(([name, check]: readonly [string, CaseFn]): Case => ({
  check,
  name,
}));
