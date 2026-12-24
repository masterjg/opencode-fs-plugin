import * as path from 'node:path';
import {
  arrayOf,
  recordOf,
  stringOf,
  withProperty,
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
  expect,
  type Mock,
  vi,
} from 'vitest';
import {
  FIVE,
  FOUR,
  ONE,
  THOUSAND,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import { makeToolContext, pathExists } from '../helpers.js';
import { suite, type SuiteCase } from './command-security-support.js';
import { buildHookTriples } from './command-data-tables.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

/** Configures a permission assertion that blocks until released. */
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

const expectJobOutcome = function expectJobOutcome(
  waited: DeepReadonly<JobEnvelope>,
  state: string,
): void {
  expect(waited.metadata).toMatchObject({ ok: false, state });
};

const waitJob = async function waitJob(
  runtime: DeepReadonly<JobRuntime>,
  jobId: unknown,
  timeoutMs: number = THOUSAND,
): Promise<JobEnvelope> {
  return await invoke(runtime.job, {
    id: jobId,
    timeoutMs,
    wait: true,
  });
};

const J1: unknown = [
  [
    'background fs jobs',
    'exposes background on every tool and registers fs.job',
    withProperty('$hook', ZERO),
  ],
  [
    'background fs jobs',
    'returns immediately, then waits for the job and returns its result',
    withProperty('$hook', ONE),
  ],
  [
    'background fs jobs',
    'times out, reports running state, and cancels a blocked job',
    withProperty('$hook', TWO),
  ],
  [
    'background fs jobs',
    'returns a failed job status when the background tool fails',
    withProperty('$hook', THREE),
  ],
  [
    'background fs jobs',
    'propagates non-FsError job control failures',
    withProperty('$hook', FOUR),
  ],
  [
    'background fs jobs',
    'rejects invalid job requests',
    withProperty('$hook', FIVE),
  ],
];

const JOB_CASES: readonly SuiteCase[] = buildHookTriples(J1, [
  async ({ editor, job }: DeepReadonly<JobRuntime>): Promise<void> => {
    await Promise.resolve();
    const others: JobTool[] = editor.tools.filter((entry: DeepReadonly<JobTool>): boolean => entry.name !== 'job');
    for (const spec of others) {
      const properties: Record<string, unknown> = recordOf(recordOf(spec.input, 'input').properties, 'properties');
      expect(properties.background).toBeDefined();
    }
    expect(job.options).toMatchObject({ namespace: 'fs', permission: 'fs_job' });
  },
  async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
    const start = await startMkdir(runtime, { path: 'background', verbose: true });
    const waited: JobEnvelope = await waitJob(runtime, start.payload.jobId);
    expect(waited.content).toContain('Directory created');
    expect(waited.metadata).toMatchObject({
      ...{ jobId: start.payload.jobId, ok: true },
      ...{ state: 'completed', timedOut: false },
    });
    expect(await pathExists(path.join(runtime.root, 'background'))).toBe(true);
    expect(await jobState(runtime, { id: start.payload.jobId })).toBe('completed');
    const listed: Record<string, unknown> = jobPayload(await invoke(runtime.job, { list: true }));
    const ids: unknown[] = arrayOf(listed.jobs, 'jobs').map((entry: unknown): unknown => recordOf(entry, 'job').id);
    expect(ids).toContain(start.payload.jobId);
    expect(await jobState(runtime, { cancel: true, id: start.payload.jobId })).toBe('completed');
  },
  async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
    const { asserted, release } = deferredAssert(runtime.setAssert);
    const start = await startMkdir(runtime, { path: 'blocked' });
    await asserted;
    const timed: Record<string, unknown> = jobPayload(await waitJob(
      runtime,
      start.payload.jobId,
      ONE,
    ));
    expect(timed).toMatchObject({ state: 'running', timedOut: true });
    expect(await jobState(runtime, { id: start.payload.jobId })).toBe('running');
    expect(await jobState(runtime, { cancel: true, id: start.payload.jobId })).toBe('running');
    release();
    const waited: JobEnvelope = await waitJob(runtime, start.payload.jobId);
    expectJobOutcome(waited, 'cancelled');
  },
  async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
    const { payload } = await backgroundStart(
      runtime.editor,
      'mkdir',
      { path: 'missing/child' },
    );
    const waited: JobEnvelope = await waitJob(runtime, payload.jobId);
    const failed: Record<string, unknown> = jobPayload(waited);
    expect(stringOf(failed.state, 'state')).toBe('failed');
    expect(failed.error).toBeTruthy();
    expect(waited.metadata.state).toBe('failed');
    expect(waited.metadata.ok).toBe(false);
  },
  async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
    const spy: Mock<(id: string, owner?: string) => JobStatus> = vi
      .spyOn(JobManager.prototype, 'status')
      .mockImplementation((): never => {
        throw new Error('boom');
      });
    await expect(runtime.job.execute({ id: 'job_x' }, makeToolContext())).rejects.toThrow('boom');
    spy.mockRestore();
  },
  async (runtime: DeepReadonly<JobRuntime>): Promise<void> => {
    const invalid: Record<string, unknown>[] = [
      {},
      { id: 'job_missing' },
      { id: 'job_x', list: true },
      { ...{ cancel: true, id: 'job_x' }, ...{ wait: true } },
      { id: 'job_x', timeoutMs: ZERO },
    ];
    await eachSequential(invalid, async (input): Promise<void> => {
      expect((await invoke(runtime.job, input)).content).toMatch(/^ERROR:/u);
    });
  },
]).map((row): SuiteCase => [row[ONE], async (): Promise<void> => {
  await row[TWO](await loadJobs());
}]);

suite('background fs jobs', JOB_CASES);
