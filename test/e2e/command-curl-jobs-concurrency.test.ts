import {
  deferredRuns,
  expectBusy,
  finishMany,
  jobManagerAt,
  releaseAll,
  startSettled,
  waitJobs,
} from './command-security-support-jobs.js';
import {
  EIGHT,
  FOUR,
  ONE,
  THREE,
  TWELVE,
  TWENTY,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { JobManager, JobStatus } from '../../src/core/jobs.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { RenderedResult } from '../../src/core/format.js';
import { suiteTable } from './command-security-support.js';
import { withProperty } from '../values.js';

/** Running and retained maxima recorded while jobs start. */
interface CapSnapshot {
  readonly maxRetained: () => number;
  readonly maxRunning: () => number;
  readonly run: () => Promise<RenderedResult>;
  readonly snapshot: () => void;
}

/** Creates a job body that snapshots caps on each start and later finishes. */
const capSnapshot = function capSnapshot(manager: DeepReadonly<JobManager>): CapSnapshot {
  let maxRetained: number = ZERO;
  let maxRunning: number = ZERO;
  const snapshot = (): void => {
    const rows: JobStatus[] = manager.list();
    maxRetained = Math.max(maxRetained, rows.length);
    maxRunning = Math.max(maxRunning, rows.filter((row: JobStatus): boolean => row.state === 'running').length);
  };
  const run = async (): Promise<RenderedResult> => {
    await Promise.resolve();
    snapshot();
    return { content: 'ok', metadata: { ok: true } };
  };
  return { ...{ maxRetained: (): number => maxRetained, maxRunning: (): number => maxRunning }, ...{ run, snapshot } };
};

const T1: unknown = [
  [
    'job retention cap',
    'holds both caps under simultaneous starts',
    withProperty('$hook', ZERO),
  ],
  [
    'job retention cap',
    'holds the running cap under simultaneous starts',
    withProperty('$hook', ONE),
  ],
];

type RunBody = () => Promise<RenderedResult>;

type Hook = () => Promise<void>;
const jobHook = (run: Hook): Hook => run;

suiteTable(T1, [
  jobHook(async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-concurrent-', { limit: FOUR, retainedLimit: FOUR });
    const pre: string[] = await finishMany(manager, THREE);
    const caps: CapSnapshot = capSnapshot(manager);
    const runs: readonly RunBody[] = Array.from({ length: TWELVE }, (): RunBody => caps.run);
    const { fulfilled, rejected } = await startSettled({
      manager,
      runs,
      tool: 'stat',
    });
    caps.snapshot();
    expect(fulfilled.length).toBeGreaterThanOrEqual(FOUR);
    expectBusy(rejected);
    expect(caps.maxRetained()).toBeLessThanOrEqual(FOUR);
    expect(caps.maxRunning()).toBeLessThanOrEqual(FOUR);
    expect(manager.list().length).toBeLessThanOrEqual(FOUR);
    for (const id of pre) {
      expect((): JobStatus => manager.status(id)).toThrow(/job not found/u);
    }
    await waitJobs(manager, manager.list());
  }),
  jobHook(async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-concurrent-running-', {
      limit: TWO,
      retainedLimit: TWENTY,
    });
    const deferred = deferredRuns(EIGHT);
    const { fulfilled, rejected } = await startSettled({
      manager,
      runs: deferred.map((item): RunBody => item.run),
      tool: 'cp',
    });
    expect(fulfilled).toHaveLength(TWO);
    expect(manager.list()).toHaveLength(TWO);
    expectBusy(rejected);
    releaseAll(deferred);
    await waitJobs(manager, fulfilled);
  }),
]);
