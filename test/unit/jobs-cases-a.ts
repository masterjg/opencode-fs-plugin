import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  abortOnSignal,
  FINISH_TIMEOUT,
  type HeldResult,
  hold,
  type JobFixture,
  jobFixture,
  settle,
} from './jobs-support.js';
import type {
  JobManager,
  JobStatus,
  JobWait,
} from '../../src/core/jobs.js';
import {
  magic0,
  magic1,
  magic10,
  magic60000,
} from '../magic-numbers.js';
import { armRunningDeadline } from '../../src/core/job-store-ops.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { executeJob } from '../../src/core/job-exec-ops.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import type { JobRecord } from '../../src/core/job-helpers.js';
import { jsonRecordOf } from '../values.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';

export const JOB_CASES_A: Map<string, () => Promise<void>> = new Map([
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
]);
