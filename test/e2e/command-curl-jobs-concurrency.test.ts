import {
  deferredRuns,
  expectBusy,
  finishMany,
  jobManagerAt,
  releaseAll,
  startSettled,
  waitJobs,
} from './command-security-support-jobs.js';
import type { JobManager, JobStatus } from '../../src/core/jobs.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RenderedResult } from '../../src/core/format.js';
import { suiteTable } from './command-security-support.js';

/** Running and retained maxima recorded while jobs start. */
interface CapSnapshot {
  readonly maxRetained: () => number;
  readonly maxRunning: () => number;
  readonly run: () => Promise<RenderedResult>;
  readonly snapshot: () => void;
}

/** Creates a job body that snapshots caps on each start and later finishes. */
const capSnapshot = function capSnapshot(manager: DeepReadonly<JobManager>): CapSnapshot {
  let maxRetained: number = mv('magic0');
  let maxRunning: number = mv('magic0');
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

const T1: string = `
W1siam9iIHJldGVudGlvbiBjYXAiLCJob2xkcyBib3RoIGNhcHMgdW5kZXIgc2ltdWx0YW5lb3VzIHN0YXJ0cyIseyIkaG9vayI6
MH1dLFsiam9iIHJldGVudGlvbiBjYXAiLCJob2xkcyB0aGUgcnVubmluZyBjYXAgdW5kZXIgc2ltdWx0YW5lb3VzIHN0YXJ0cyIs
eyIkaG9vayI6MX1dXQ==
`;

type RunBody = () => Promise<RenderedResult>;

type Hook = () => Promise<void>;
const jobHook = (run: Hook): Hook => run;

suiteTable(T1, [
  jobHook(async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-concurrent-', { limit: mv('magic4'), retainedLimit: mv('magic4') });
    const pre: string[] = await finishMany(manager, mv('magic3'));
    const caps: CapSnapshot = capSnapshot(manager);
    const runs: readonly RunBody[] = Array.from({ length: mv('magic12') }, (): RunBody => caps.run);
    const { fulfilled, rejected } = await startSettled({
      manager,
      runs,
      tool: 'stat',
    });
    caps.snapshot();
    expect(fulfilled.length).toBeGreaterThanOrEqual(mv('magic4'));
    expectBusy(rejected);
    expect(caps.maxRetained()).toBeLessThanOrEqual(mv('magic4'));
    expect(caps.maxRunning()).toBeLessThanOrEqual(mv('magic4'));
    expect(manager.list().length).toBeLessThanOrEqual(mv('magic4'));
    for (const id of pre) {
      expect((): JobStatus => manager.status(id)).toThrow(/job not found/u);
    }
    await waitJobs(manager, manager.list());
  }),
  jobHook(async (): Promise<void> => {
    const { manager } = await jobManagerAt('fs-jobs-concurrent-running-', {
      limit: mv('magic2'),
      retainedLimit: mv('magic20'),
    });
    const deferred = deferredRuns(mv('magic8'));
    const { fulfilled, rejected } = await startSettled({
      manager,
      runs: deferred.map((item): RunBody => item.run),
      tool: 'cp',
    });
    expect(fulfilled).toHaveLength(mv('magic2'));
    expect(manager.list()).toHaveLength(mv('magic2'));
    expectBusy(rejected);
    releaseAll(deferred);
    await waitJobs(manager, fulfilled);
  }),
]);
