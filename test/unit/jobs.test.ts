import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  JobManager,
  type JobManagerOptions,
  type JobStatus,
  type JobWait,
} from '../../src/core/jobs.js';
import {
  magic0,
  magic0o000,
  magic0o700,
  magic1,
  magic10,
  magic20,
  magic60,
  magic60000,
} from '../magic-numbers.js';
import { runtimeCleanups, runtimeRoots } from '../setup-runtime.js';
import { armRunningDeadline } from '../../src/core/job-store-ops.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { disposeDuringWriteCase } from './jobs-pending-write-support.js';
import { executeJob } from '../../src/core/job-exec-ops.js';
import { FsError } from '../../src/core/errors.js';
import type { JobRecord } from '../../src/core/job-helpers.js';
import { jsonRecordOf } from '../values.js';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';

const FINISH_TIMEOUT: number = 1000;

/** A job result that the test releases explicitly. */
interface HeldResult {
  promise: Promise<RenderedResult>;
  release: (value: DeepReadonly<RenderedResult | PromiseLike<RenderedResult>>) => void;
}

/** A manager plus the status directory it writes to. */
interface JobFixture {
  dir: string;
  manager: JobManager;
}

/**
 * Creates a promise that stays pending until the test releases it.
 *
 * @returns The pending promise and its release function.
 */
const hold = function hold(): HeldResult {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  const held: HeldResult = { promise: gate.promise, release: gate.resolve };
  return held;
};

/**
 * Rejects when the job signal aborts.
 *
 * @param signal - Cancellation signal supplied by the manager.
 * @param message - Rejection message.
 * @returns A promise that never resolves.
 */
const abortOnSignal = async function abortOnSignal(
  signal: DeepReadonly<AbortSignal>,
  message: string,
): Promise<RenderedResult> {
  const rejection: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  signal.addEventListener(
    'abort',
    (): void => {
      rejection.reject(new Error(message));
    },
    { once: true },
  );
  return await rejection.promise;
};

/**
 * Registers a temporary root for teardown.
 *
 * @param dir - Temporary root.
 * @returns The same root.
 */
const trackRoot = function trackRoot(dir: string): string {
  runtimeRoots().push(dir);
  return dir;
};

/**
 * Registers a manager's disposal for teardown.
 *
 * @param manager - Manager to dispose.
 * @returns Nothing.
 */
const track = function track(manager: DeepReadonly<JobManager>): void {
  runtimeCleanups().push(manager.dispose.bind(manager));
};

/**
 * Creates a manager over a fresh temporary status directory.
 *
 * @param prefix - Temporary directory prefix.
 * @param options - Manager limits and clock.
 * @returns The directory and its manager.
 */
const jobFixture = async (prefix: string, options: JobManagerOptions = {}): Promise<JobFixture> => {
  const root: string = await makeRoot(prefix);
  const manager: JobManager = new JobManager({ dir: trackRoot(root), ...options });
  track(manager);
  const fixture: JobFixture = { dir: root, manager };
  return fixture;
};

/** Runs one immediate job to completion. */
const settle = async (
  manager: DeepReadonly<JobManager>,
  tool: string,
  timeoutMs: number = FINISH_TIMEOUT,
): Promise<JobWait> =>
  await manager
    .start(tool, async (): Promise<RenderedResult> => {
      await Promise.resolve();
      return ok;
    })
    .then(async (job: JobStatus): Promise<JobWait> => await manager.wait(job.id, timeoutMs));

const CASES: Map<string, () => Promise<void>> = new Map([
  [
    'starts a running job and writes its status file',
    async (): Promise<void> => {
      const fixture: JobFixture = await jobFixture('fs-jobs-test-', { ttlMs: magic60000 });
      const gate: HeldResult = hold();
      const job: JobStatus = await fixture.manager.start('cp', async (): Promise<RenderedResult> => await gate.promise);
      expect(job.state).toBe('running');
      expect(fixture.manager.status(job.id).state).toBe('running');
      expect(fixture.manager.list()).toHaveLength(magic1);
      const status: Record<string, unknown> = jsonRecordOf(
        await fs.readFile(path.join(fixture.dir, `${job.id}.json`), 'utf8'),
      );
      expect(status).toMatchObject({
        id: job.id,
        state: 'running',
        tool: 'cp',
      });
      gate.release(ok);
      const waited: JobWait = await fixture.manager.wait(job.id, FINISH_TIMEOUT);
      expect(waited).toMatchObject({ result: ok, timedOut: false });
      expect(waited.status.state).toBe('completed');
    },
  ],
  [
    'records failures and returns their error',
    async (): Promise<void> => {
      const manager: JobManager = (await jobFixture('fs-jobs-test-')).manager;
      const job: JobStatus = await manager.start('grep', async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('boom');
      });
      const waited: JobWait = await manager.wait(job.id, FINISH_TIMEOUT);
      expect(waited).toMatchObject({ status: { error: 'boom', state: 'failed' }, timedOut: false });
      expect(waited.result).toBeUndefined();
    },
  ],
  [
    'cancels a running job through its signal',
    async (): Promise<void> => {
      const { manager }: JobFixture = await jobFixture('fs-jobs-test-');
      const job: JobStatus = await manager.start(
        'rm',
        async (signal: DeepReadonly<AbortSignal>): Promise<RenderedResult> => await abortOnSignal(signal, 'aborted'),
      );
      expect(manager.cancel(job.id).state).toBe('running');
      const waited: JobWait = await manager.wait(job.id, FINISH_TIMEOUT);
      expect(waited.status).toMatchObject({ error: 'aborted', state: 'cancelled' });
    },
  ],
  [
    'does not cancel a completed job',
    async (): Promise<void> => {
      const fixture = await jobFixture('fs-jobs-test-');
      const settled: JobWait = await settle(fixture.manager, 'stat');
      expect(settled.status.state).toBe('completed');
      expect(fixture.manager.cancel(settled.status.id).state).toBe('completed');
    },
  ],
  [
    'returns a timeout before the job finishes and can be waited again',
    async (): Promise<void> => {
      const { manager } = await jobFixture('fs-jobs-test-', {});
      const gate: HeldResult = hold();
      const job: JobStatus = await manager.start('tar', async (): Promise<RenderedResult> => await gate.promise);
      const before: JobWait = await manager.wait(job.id, magic10);
      expect(before).toMatchObject({ status: { state: 'running' }, timedOut: true });
      gate.release(ok);
      const after: JobWait = await manager.wait(job.id, FINISH_TIMEOUT);
      expect(after.timedOut).toBe(false);
      expect(after.status.state).toBe('completed');
      expect(after.result).toEqual(ok);
    },
  ],
  [
    'enforces the concurrency limit',
    async (): Promise<void> => {
      const gate: HeldResult = hold();
      const { manager }: JobFixture = await jobFixture('fs-jobs-limit-', { limit: magic1 });
      const first: JobStatus = await manager.start('cp', async (): Promise<RenderedResult> => await gate.promise);
      const blocked: Promise<JobStatus> = manager.start('cp', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      await expect(blocked).rejects.toMatchObject({ code: 'busy' });
      gate.release(ok);
      await manager.wait(first.id, FINISH_TIMEOUT);
      const second: JobWait = await settle(manager, 'cp');
      expect(second.status.state).toBe('completed');
    },
  ],
  [
    'reports a missing job',
    async (): Promise<void> => {
      const { manager } = await jobFixture('fs-jobs-test-', {});
      expect((): JobStatus => manager.status('missing')).toThrow(FsError);
      expect((): JobStatus => manager.cancel('missing')).toThrow(FsError);
      const missing: Promise<JobWait> = manager.wait('missing', magic10);
      await expect(missing).rejects.toMatchObject({ code: 'not-found' });
    },
  ],
  [
    'ignores missing jobs in execution and deadline helpers',
    async (): Promise<void> => {
      const jobs: Map<string, JobRecord> = new Map();
      await executeJob(
        jobs,
        'missing',
        async (): Promise<RenderedResult> => {
          await Promise.resolve();
          return ok;
        },
        {
          dir: '',
          maxResultBytes: magic1,
          now: (): number => magic0,
          ttlMs: magic1,
        },
      );
      armRunningDeadline(
        jobs,
        'missing',
        magic1,
      );
      expect(jobs.size).toBe(magic0);
    },
  ],
  [
    'fails to start when the status directory cannot be created',
    async (): Promise<void> => {
      const dir: string = trackRoot(await makeRoot('fs-jobs-file-'));
      const file: string = `${dir}/not-a-dir`;
      await fs.writeFile(file, 'x');
      const manager: JobManager = new JobManager({ dir: file });
      track(manager);
      const rejected: Promise<JobStatus> = manager.start('cp', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      await expect(rejected).rejects.toThrow();
      expect(manager.list()).toEqual([]);
    },
  ],
  [
    'reports an inaccessible status directory component',
    async (): Promise<void> => {
      const base: string = await makeRoot('fs-jobs-locked-');
      runtimeRoots().push(base);
      const locked: string = path.join(base, 'locked');
      await fs.mkdir(locked);
      await fs.chmod(locked, magic0o000);
      const manager: JobManager = new JobManager({ dir: path.join(locked, 'jobs') });
      track(manager);
      try {
        await expect(
          manager.start('cp', async (): Promise<RenderedResult> => {
            await Promise.resolve();
            return ok;
          }),
        ).rejects.toMatchObject({ code: 'access' });
        expect(manager.list()).toEqual([]);
      } catch (error: unknown) {
        await fs.chmod(locked, magic0o700);
        throw error;
      }
      await fs.chmod(locked, magic0o700);
    },
  ],
  [
    'aborts a job that exceeds the running TTL',
    async (): Promise<void> => {
      const active: JobManager = (await jobFixture('fs-jobs-running-ttl-', { ttlMs: magic20 })).manager;
      const job: JobStatus = await active.start(
        'cp',
        async (signal: DeepReadonly<AbortSignal>): Promise<RenderedResult> => await abortOnSignal(signal, 'ttl'),
      );
      const outcome: JobWait = await active.wait(job.id, FINISH_TIMEOUT);
      expect(outcome.status.state).toBe('cancelled');
      expect(outcome.status.error).toBe('ttl');
    },
  ],
  [
    'removes completed jobs and status files after the cleanup TTL',
    async (): Promise<void> => {
      const { dir, manager }: JobFixture = await jobFixture('fs-jobs-cleanup-', { ttlMs: magic20 });
      const settled: JobWait = await settle(manager, 'stat');
      const jobId: string = settled.status.id;
      await new Promise((resolve: (value: unknown) => void): void => {
        setTimeout(resolve, magic60);
      });
      expect(manager.list()).toEqual([]);
      await expect(fs.access(path.join(dir, `${jobId}.json`))).rejects.toThrow();
    },
  ],
  [
    'lists jobs newest first and disposes running jobs',
    async (): Promise<void> => {
      let clock: number = 100;
      const dir: string = trackRoot(await makeRoot('fs-jobs-list-'));
      const manager: JobManager = new JobManager({
        dir,
        now: (): number => {
          clock += magic1;
          return clock;
        },
        ttlMs: magic60000,
      });
      track(manager);
      const gate: HeldResult = hold();
      let aborted: boolean = false;
      const first: JobStatus = await manager.start(
        'cp',
        async (signal: DeepReadonly<AbortSignal>): Promise<RenderedResult> => {
          signal.addEventListener('abort', (): void => {
            aborted = true;
          });
          return await gate.promise;
        },
      );
      const second: JobStatus = await manager.start('stat', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      expect(manager.list().map((job: JobStatus): string => job.id)).toEqual([second.id, first.id]);
      const disposal: Promise<void> = manager.dispose();
      expect(aborted).toBe(true);
      expect(manager.list()).toEqual([]);
      gate.release(ok);
      await disposal;
      await new Promise((resolve: (value: unknown) => void): void => {
        setTimeout(resolve, magic20);
      });
      const status: Record<string, unknown> = jsonRecordOf(await fs.readFile(first.statusPath, 'utf8'));
      expect(status.state).toBe('running');
      expect(manager.list()).toEqual([]);
    },
  ],
  ['dispose waits for an in-flight final status write', disposeDuringWriteCase],
]);

describe('JobManager', (): void => {
  it.each([...CASES])('%s', async (name: string, run: () => Promise<void>): Promise<void> => {
    expect(name).toBeTruthy();
    await run();
  });
});
