import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  failStatusRemoval,
  injectOp,
  jobCase,
  ok,
  settledJob,
} from './core-error-mapping-support.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { setTimeout as delay } from 'node:timers/promises';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RenderedResult } from '../../src/core/format.js';
import { resolveArchiveTarget } from '../../src/core/safe-output.js';
import { sandboxFixture } from './core-error-mapping-fixtures.js';

const FIRST_JOB_BODY = async (
  manager: DeepReadonly<JobManager>,
  dir: string,
): Promise<void> => {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  const job: JobStatus = await manager.start('cp', async (): Promise<RenderedResult> => await gate.promise);
  injectOp('writeFile', dir);
  gate.resolve(ok);
  const waited: JobWait = await manager.wait(job.id, mv('magic1000'));
  expect([waited.status.state, waited.result]).toEqual(['completed', ok]);
};

const RETAINED_BODY = async (manager: DeepReadonly<JobManager>): Promise<void> => {
  const first: JobStatus = await settledJob({ manager, tool: 'cp' });
  failStatusRemoval(first);
  const second: JobStatus = await manager.start('stat', async (): Promise<RenderedResult> => await Promise.resolve(ok));
  expect(manager.list().map((job: JobStatus): string => job.id)).toEqual([second.id]);
  await manager.wait(second.id, mv('magic1000'));
};

const TTL_BODY = async (manager: DeepReadonly<JobManager>): Promise<void> => {
  const job: JobStatus = await settledJob({ manager, tool: 'stat' });
  failStatusRemoval(job);
  await delay(mv('magic200'));
  expect(manager.list()).toEqual([]);
};

export const INJECTED_CASES_B: readonly Case[] = [
  jobCase(
    'keeps the job result when the final status write fails',
    {},
    FIRST_JOB_BODY,
  ),
  jobCase(
    'survives a retained status-file cleanup failure',
    { retainedLimit: mv('magic1'), ttlMs: mv('magic60000') },
    RETAINED_BODY,
  ),
  jobCase(
    'survives a cleanup-TTL status-file failure',
    { ttlMs: mv('magic50') },
    TTL_BODY,
  ),
];

export const realErrnoCase: () => Promise<void> = async () => {
  const { root, sandbox } = await sandboxFixture();
  const locked: string = path.join(root, 'locked');
  await fs.mkdir(locked);
  await fs.chmod(locked, mv('magic0o000'));
  const restoreMode: number = mv('magic0o700');
  try {
    await expect(resolveArchiveTarget(
      sandbox,
      root,
      'locked/target',
      'file',
    )).rejects.toMatchObject({ code: 'access' });
  } finally {
    await fs.chmod(locked, restoreMode);
  }
};
