import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  abortOnSignal,
  FINISH_TIMEOUT,
  type HeldResult,
  hold,
  jobFixture,
  settle,
  track,
  trackRoot,
} from './jobs-support.js';
import {
  JobManager,
  type JobStatus,
  type JobWait,
} from '../../src/core/jobs.js';
import {
  magic1,
  magic20,
  magic60,
  magic60000,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { disposeDuringWriteCase } from './jobs-pending-write-support.js';
import { expect } from 'vitest';
import { jsonRecordOf } from '../values.js';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';

const advancingManager = function advancingManager(dir: string): JobManager {
  let clock: number = 100;
  return new JobManager({
    dir,
    now: (): number => {
      clock += magic1;
      return clock;
    },
    ttlMs: magic60000,
  });
};

interface AbortableJob {
  readonly aborted: () => boolean;
  readonly first: JobStatus;
}

const startAbortableJob = async function startAbortableJob(
  manager: DeepReadonly<JobManager>,
  gate: DeepReadonly<HeldResult>,
): Promise<AbortableJob> {
  const state: { aborted: boolean } = { aborted: false };
  const first: JobStatus = await manager.start(
    'cp',
    async (signal: DeepReadonly<AbortSignal>): Promise<RenderedResult> => {
      signal.addEventListener('abort', (): void => {
        state.aborted = true;
      });
      return await gate.promise;
    },
  );
  return { aborted: (): boolean => state.aborted, first };
};

const finishPending = async function finishPending(): Promise<void> {
  await new Promise<void>((resolve: () => void): void => {
    setTimeout(resolve, magic20);
  });
};

export const JOB_CASES_B: Map<string, () => Promise<void>> = new Map([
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
      const { dir, manager }: { dir: string; manager: JobManager } = await jobFixture('fs-jobs-cleanup-', {
        ttlMs: magic20,
      });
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
      const dir: string = trackRoot(await makeRoot('fs-jobs-list-'));
      const manager: JobManager = advancingManager(dir);
      track(manager);
      const gate: HeldResult = hold();
      const { aborted, first } = await startAbortableJob(manager, gate);
      const second: JobStatus = await manager.start('stat', async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      expect(manager.list().map((job: JobStatus): string => job.id)).toEqual([second.id, first.id]);
      const disposal: Promise<void> = manager.dispose();
      expect(aborted()).toBe(true);
      expect(manager.list()).toEqual([]);
      gate.release(ok);
      await disposal;
      await finishPending();
      const status: Record<string, unknown> = jsonRecordOf(await fs.readFile(first.statusPath, 'utf8'));
      expect(status.state).toBe('running');
      expect(manager.list()).toEqual([]);
    },
  ],
  ['dispose waits for an in-flight final status write', disposeDuringWriteCase],
]);
