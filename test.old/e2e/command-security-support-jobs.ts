import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import {
  NUMBER_60000,
  THOUSAND,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import type { RenderedResult } from '../../src/core/format.js';
import { runtimeCleanups } from '../setup-runtime.js';
import { temp } from './command-security-support-env.js';

/** Optional cap overrides for a test job manager. */
interface JobCaps {
  readonly limit?: number;
  readonly maxResultBytes?: number;
  readonly retainedLimit?: number;
}

/** Release callback for one paused job. */
type Release = (value: DeepReadonly<RenderedResult>) => void;
type JobRun = () => Promise<RenderedResult>;

/** A deferred job body with a release handle. */
export interface DeferredRun {
  readonly release: Release;
  readonly run: () => Promise<RenderedResult>;
}

/** A running job and its release handle. */
interface PausedJob { readonly job: JobStatus; readonly release: Release }

/** Creates a job body that resolves after one microtask. */
export const staticRun = (
  content: string = 'ok',
  metadata: DeepReadonly<Record<string, unknown>> = {},
): () => Promise<RenderedResult> => async (): Promise<RenderedResult> => {
  await Promise.resolve();
  return { content, metadata: { ...metadata } };
};

/** Creates a job body that fails after one microtask. */
export const failRun = (message: string): () => Promise<never> => async (): Promise<never> => {
  const failure: Error = new Error(message);
  await Promise.resolve();
  throw failure;
};

/** Creates a job that completes with the given result. */
const startStatic = async (
  manager: DeepReadonly<JobManager>,
  content?: string,
  metadata?: DeepReadonly<Record<string, unknown>>,
  owner?: string,
): Promise<JobStatus> => await manager.start(
  'stat',
  staticRun(content ?? 'ok', metadata ?? {}),
  owner,
);

/** Creates a job manager that is disposed with the test. */
export const jobManager = (dir: string, extra: DeepReadonly<JobCaps> = {}): JobManager => {
  const manager: JobManager = new JobManager({
    dir,
    ttlMs: NUMBER_60000,
    ...extra,
  });
  runtimeCleanups().push(async (): Promise<void> => await manager.dispose());
  return manager;
};

/** Creates a temporary directory with a job manager bound to it. */
export const jobManagerAt = async (
  prefix: string,
  extra: DeepReadonly<JobCaps> = {},
): Promise<{ readonly dir: string; readonly manager: JobManager }> => {
  const dir: string = await temp(prefix);
  return { dir, manager: jobManager(dir, extra) };
};

/** Completes one job and returns its id. */
export const finished = async (manager: DeepReadonly<JobManager>): Promise<string> => {
  const job: JobStatus = await startStatic(
    manager,
    'ok',
    { ok: true },
  );
  await manager.wait(job.id, THOUSAND);
  return job.id;
};

/** Completes several jobs in order and returns their ids. */
export const finishMany = async (
  manager: DeepReadonly<JobManager>,
  count: number,
): Promise<string[]> => {
  const ids: string[] = [];
  await eachSequential(Array.from({ length: count }, (): number => ZERO), async (): Promise<void> => {
    ids.push(await finished(manager));
  });
  return ids;
};

/** Returns a deferred run function whose result the caller releases later. */
const deferredRun = (): DeferredRun => {
  let resolver: ((value: DeepReadonly<RenderedResult>) => void) | undefined = NO_VALUE;
  const run = async (): Promise<RenderedResult> => await new Promise<RenderedResult>((resolve): void => {
    resolver = (value: DeepReadonly<RenderedResult>): void => {
      resolve({ content: value.content, metadata: { ...value.metadata } });
    };
  });
  const release = (value: DeepReadonly<RenderedResult>): void => {
    if (resolver !== NO_VALUE) {
      resolver(value);
    }
  };
  return { release, run };
};

/** Creates several deferred job bodies. */
export const deferredRuns = function deferredRuns(count: number): DeferredRun[] {
  const created: DeferredRun[] = Array.from({ length: count }, (): DeferredRun => deferredRun());
  return created;
};

/** Starts a job that stays running until the test releases it. */
export const paused = async (manager: DeepReadonly<JobManager>): Promise<PausedJob> => {
  const deferred: DeferredRun = deferredRun();
  const job: JobStatus = await manager.start('cp', deferred.run);
  return { job, release: deferred.release };
};

/** Splits settled results into values and reasons. */
const splitSettled = (
  results: readonly DeepReadonly<PromiseSettledResult<JobStatus>>[],
): { fulfilled: JobStatus[]; rejected: unknown[] } => {
  const fulfilled: JobStatus[] = [];
  const rejected: unknown[] = [];
  for (const entry of results) {
    if (entry.status === 'fulfilled') {
      fulfilled.push(entry.value);
    } else {
      rejected.push(entry.reason);
    }
  }
  return {
    fulfilled,
    rejected,
  };
};

type StartRequest = Readonly<{
  manager: DeepReadonly<JobManager>;
  runs: readonly JobRun[];
  tool: string;
}>;

/** Starts a batch of jobs simultaneously and splits the settled results. */
export const startSettled = async function startSettled(
  request: StartRequest,
): Promise<{ fulfilled: JobStatus[]; rejected: unknown[] }> {
  const settled: PromiseSettledResult<JobStatus>[] = await Promise.allSettled(
    request.runs.map(async (run: JobRun): Promise<JobStatus> => await request.manager.start(request.tool, run)),
  );
  return splitSettled(settled);
};

/** Asserts that every rejected job start failed with a busy code. */
export const expectBusy = function expectBusy(rejected: readonly unknown[]): void {
  rejected.forEach((reason: unknown): void => {
    expect(reason).toMatchObject({ code: 'busy' });
  });
};

/** Waits for every job row to finish. */
export const waitJobs = async function waitJobs(
  manager: DeepReadonly<JobManager>,
  rows: readonly JobStatus[],
): Promise<void> {
  await Promise.all(rows.map(async (row: JobStatus): Promise<void> => {
    await manager.wait(row.id, THOUSAND);
  }));
};

/** Releases every deferred job with a successful result. */
export const releaseAll = (items: readonly DeferredRun[]): void => {
  items.forEach((item: DeferredRun): void => {
    item.release({ content: 'ok', metadata: { ok: true } });
  });
};

/** Asserts that a job start is refused with a matching message. */
export const expectRefused = async (
  manager: DeepReadonly<JobManager>,
  pattern: DeepReadonly<RegExp>,
): Promise<void> => {
  await expect(manager.start('stat', staticRun('ok', {}))).rejects.toThrow(pattern);
};
