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
  expect,
  type Mock,
  vi,
} from 'vitest';
import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import {
  makeToolContext,
  pathExists,
} from '../helpers.js';
import { ONE, TWO } from '../../src/core/numbers.js';
import { suite, type SuiteCase } from './command-security-support.js';
import { decodeHookTriples } from './command-data-tables.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { mv } from '../magic-numbers.js';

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
  timeoutMs: number = mv('magic1000'),
): Promise<JobEnvelope> {
  return await invoke(runtime.job, {
    id: jobId,
    timeoutMs,
    wait: true,
  });
};

const J1: string = `
W1siYmFja2dyb3VuZCBmcyBqb2JzIiwiZXhwb3NlcyBiYWNrZ3JvdW5kIG9uIGV2ZXJ5IHRvb2wgYW5kIHJlZ2lzdGVycyBmcy5q
b2IiLHsiJGhvb2siOjB9XSxbImJhY2tncm91bmQgZnMgam9icyIsInJldHVybnMgaW1tZWRpYXRlbHksIHRoZW4gd2FpdHMgZm9y
IHRoZSBqb2IgYW5kIHJldHVybnMgaXRzIHJlc3VsdCIseyIkaG9vayI6MX1dLFsiYmFja2dyb3VuZCBmcyBqb2JzIiwidGltZXMg
b3V0LCByZXBvcnRzIHJ1bm5pbmcgc3RhdGUsIGFuZCBjYW5jZWxzIGEgYmxvY2tlZCBqb2IiLHsiJGhvb2siOjJ9XSxbImJhY2tn
cm91bmQgZnMgam9icyIsInJldHVybnMgYSBmYWlsZWQgam9iIHN0YXR1cyB3aGVuIHRoZSBiYWNrZ3JvdW5kIHRvb2wgZmFpbHMi
LHsiJGhvb2siOjN9XSxbImJhY2tncm91bmQgZnMgam9icyIsInByb3BhZ2F0ZXMgbm9uLUZzRXJyb3Igam9iIGNvbnRyb2wgZmFp
bHVyZXMiLHsiJGhvb2siOjR9XSxbImJhY2tncm91bmQgZnMgam9icyIsInJlamVjdHMgaW52YWxpZCBqb2IgcmVxdWVzdHMiLHsi
JGhvb2siOjV9XV0=
`;

const JOB_CASES: readonly SuiteCase[] = decodeHookTriples(J1, [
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
      mv('magic1'),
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
      { id: 'job_x', timeoutMs: mv('magic0') },
    ];
    await eachSequential(invalid, async (input): Promise<void> => {
      expect((await invoke(runtime.job, input)).content).toMatch(/^ERROR:/u);
    });
  },
]).map((row): SuiteCase => [row[ONE], async (): Promise<void> => {
  await row[TWO](await loadJobs());
}]);

suite('background fs jobs', JOB_CASES);
