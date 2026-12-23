import * as path from 'node:path';
import {
  arrayOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  backgroundStart,
  invoke,
  type JobEnvelope,
  jobPayload,
  type JobRuntime,
  jobState,
  type JobTool,
  loadJobs,
  startMkdir,
} from './jobs-support.js';
import {
  describe,
  expect,
  it,
  type Mock,
  vi,
} from 'vitest';
import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import {
  magic0,
  magic1,
  magic1000,
} from '../magic-numbers.js';
import {
  makeToolContext,
  pathExists,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

/**
 * Configures a permission assertion that blocks until released.
 *
 * @param setAssert - Permission assert setter.
 * @returns The assertion promise and release callback.
 */
const deferredAssert = function deferredAssert(
  setAssert: JobRuntime['setAssert'],
): { asserted: Promise<void>; release: () => void } {
  let release!: () => void;
  const asserted: Promise<void> = new Promise<void>(
    (resolve: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
      setAssert(
        async (): Promise<void> => await new Promise<void>(
          (done: (value: DeepReadonly<void | PromiseLike<void>>) => void): void => {
            release = done;
            resolve();
          },
        ),
      );
    },
  );
  return {
    asserted,
    release: (): void => {
      release();
    },
  };
};

/**
 * Registers one background-jobs case as a vitest test.
 *
 * @param name - Case name.
 * @param run - Case body.
 */
const registerCase = function registerCase([name, run]: readonly [
  name: string,
  run: (runtime: DeepReadonly<JobRuntime>) => Promise<void>,
]): void {
  it(name, async (): Promise<void> => {
    await run(await loadJobs());
  });
};

const JOB_CASES: readonly (readonly [name: string, run: (runtime: DeepReadonly<JobRuntime>) => Promise<void>])[] = [
  [
    'exposes background on every tool and registers fs.job',
    async ({ editor, job }: DeepReadonly<JobRuntime>): Promise<void> => {
      await Promise.resolve();
      const others: JobTool[] = editor.tools.filter((entry: DeepReadonly<JobTool>): boolean => entry.name !== 'job');
      for (const spec of others) {
        const properties: Record<string, unknown> = recordOf(recordOf(spec.input, 'input').properties, 'properties');
        expect(properties.background).toBeDefined();
      }
      expect(job.options).toMatchObject({ namespace: 'fs', permission: 'fs_job' });
    },
  ],
  [
    'returns immediately, then waits for the job and returns its result',
    async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
      const start = await startMkdir(runtime, { path: 'background', verbose: true });
      const waited: JobEnvelope = await invoke(runtime.job, { id: start.payload.jobId, wait: true });
      expect(waited.content).toContain('Directory created');
      expect(waited.metadata).toMatchObject({
        jobId: start.payload.jobId,
        ok: true,
        state: 'completed',
        timedOut: false,
      });
      expect(await pathExists(path.join(runtime.root, 'background'))).toBe(true);
      expect(await jobState(runtime, { id: start.payload.jobId })).toBe('completed');
      const listed: Record<string, unknown> = jobPayload(await invoke(runtime.job, { list: true }));
      const ids: unknown[] = arrayOf(listed.jobs, 'jobs').map((entry: unknown): unknown => recordOf(entry, 'job').id);
      expect(ids).toContain(start.payload.jobId);
      expect(await jobState(runtime, { cancel: true, id: start.payload.jobId })).toBe('completed');
    },
  ],
  [
    'times out, reports running state, and cancels a blocked job',
    async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
      const { asserted, release } = deferredAssert(runtime.setAssert);
      const start = await startMkdir(runtime, { path: 'blocked' });
      await asserted;
      const timed: Record<string, unknown> = jobPayload(
        await invoke(runtime.job, {
          id: start.payload.jobId,
          timeoutMs: magic1,
          wait: true,
        }),
      );
      expect(timed).toMatchObject({ state: 'running', timedOut: true });
      expect(await jobState(runtime, { id: start.payload.jobId })).toBe('running');
      expect(await jobState(runtime, { cancel: true, id: start.payload.jobId })).toBe('running');
      release();
      const waited: JobEnvelope = await invoke(runtime.job, {
        id: start.payload.jobId,
        timeoutMs: magic1000,
        wait: true,
      });
      expect(waited.metadata).toMatchObject({ ok: false, state: 'cancelled' });
    },
  ],
  [
    'returns a failed job status when the background tool fails',
    async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
      const { payload } = await backgroundStart(
        runtime.editor,
        'mkdir',
        { path: 'missing/child' },
      );
      const waited: JobEnvelope = await invoke(runtime.job, {
        id: payload.jobId,
        timeoutMs: magic1000,
        wait: true,
      });
      const failed: Record<string, unknown> = jobPayload(waited);
      expect(stringOf(failed.state, 'state')).toBe('failed');
      expect(failed.error).toBeTruthy();
      expect(waited.metadata).toMatchObject({ ok: false, state: 'failed' });
    },
  ],
  [
    'propagates non-FsError job control failures',
    async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
      const spy: Mock<(id: string, owner?: string) => JobStatus> = vi
        .spyOn(JobManager.prototype, 'status')
        .mockImplementation((): never => {
          throw new Error('boom');
        });
      await expect(runtime.job.execute({ id: 'job_x' }, makeToolContext())).rejects.toThrow('boom');
      spy.mockRestore();
    },
  ],
  [
    'rejects invalid job requests',
    async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
      const invalid: Record<string, unknown>[] = [
        {},
        { id: 'job_missing' },
        { id: 'job_x', list: true },
        {
          cancel: true,
          id: 'job_x',
          wait: true,
        },
        { id: 'job_x', timeoutMs: magic0 },
      ];
      await eachSequential(invalid, async (input): Promise<void> => {
        expect((await invoke(runtime.job, input)).content).toMatch(/^ERROR:/u);
      });
    },
  ],
];

describe('background fs jobs', (): void => {
  JOB_CASES.forEach(registerCase);
});
