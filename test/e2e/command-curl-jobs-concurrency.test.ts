import {
  deferredRuns,
  finished,
  jobManager,
  splitSettled,
} from './command-security-support-jobs.js';
import type { JobManager, JobStatus } from '../../src/core/jobs.js';
import {
  magic0,
  magic1,
  magic1000,
  magic12,
  magic2,
  magic20,
  magic4,
  magic8,
} from '../magic-numbers.js';
import { suite, type SuiteCase } from './command-security-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { RenderedResult } from '../../src/core/format.js';
import { temp } from './command-security-support-env.js';

/** Running and retained maxima recorded while jobs start. */
interface CapSnapshot {
  readonly maxRetained: () => number;
  readonly maxRunning: () => number;
  readonly run: () => Promise<RenderedResult>;
  readonly snapshot: () => void;
}

/**
 * Creates a job body that snapshots caps on each start and later finishes.
 *
 * @param manager - Job manager.
 * @returns The snapshot accessors and job body.
 */
const capSnapshot = function capSnapshot(manager: DeepReadonly<JobManager>): CapSnapshot {
  let maxRetained: number = magic0;
  let maxRunning: number = magic0;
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
  return {
    maxRetained: (): number => maxRetained,
    maxRunning: (): number => maxRunning,
    run,
    snapshot,
  };
};

/** Waits for every listed job to finish. */
const waitAll = async function waitAll(manager: DeepReadonly<JobManager>, rows: readonly JobStatus[]): Promise<void> {
  await eachSequential(rows, async (row: JobStatus): Promise<void> => {
    await manager.wait(row.id, magic1000);
  });
};

const CASES: readonly SuiteCase[] = [
  [
    'holds both caps under simultaneous starts',
    async (): Promise<void> => {
      const dir: string = await temp('fs-jobs-concurrent-');
      const manager = jobManager(dir, { limit: magic4, retainedLimit: magic4 });
      const pre: string[] = [];
      await eachSequential([
        magic0,
        magic1,
        magic2,
      ], async (): Promise<void> => {
        pre.push(await finished(manager));
      });
      const caps: CapSnapshot = capSnapshot(manager);
      const results = await Promise.allSettled(
        Array.from({ length: magic12 }, async (): Promise<JobStatus> => await manager.start('stat', caps.run)),
      );
      caps.snapshot();

      const { fulfilled, rejected } = splitSettled(results);
      expect(fulfilled.length).toBeGreaterThanOrEqual(magic4);
      for (const reason of rejected) {
        expect(reason).toMatchObject({ code: 'busy' });
      }
      expect(caps.maxRetained()).toBeLessThanOrEqual(magic4);
      expect(caps.maxRunning()).toBeLessThanOrEqual(magic4);
      expect(manager.list().length).toBeLessThanOrEqual(magic4);
      for (const id of pre) {
        expect((): JobStatus => manager.status(id)).toThrow(/job not found/u);
      }
      await waitAll(manager, manager.list());
    },
  ],
  [
    'holds the running cap under simultaneous starts',
    async (): Promise<void> => {
      const manager = jobManager(await temp('fs-jobs-concurrent-running-'), { limit: magic2, retainedLimit: magic20 });
      const deferred = deferredRuns(magic8);
      const results = await Promise.allSettled(
        deferred.map(async (item): Promise<JobStatus> => await manager.start('cp', item.run)),
      );
      const { fulfilled, rejected } = splitSettled(results);

      expect(fulfilled).toHaveLength(magic2);
      expect(manager.list()).toHaveLength(magic2);
      for (const reason of rejected) {
        expect(reason).toMatchObject({ code: 'busy' });
      }
      for (const item of deferred) {
        item.release({ content: 'ok', metadata: { ok: true } });
      }
      await waitAll(manager, fulfilled);
    },
  ],
];

suite('job retention cap', CASES);
