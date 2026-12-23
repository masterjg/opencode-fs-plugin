import { JobManager, type JobStatus } from '../../src/core/jobs.js';
import { magic1000, magic60000 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import type { RenderedResult } from '../../src/core/format.js';
import { runtimeCleanups } from '../setup-runtime.js';

/** Optional cap overrides for a test job manager. */
interface JobCaps {
  readonly limit?: number;
  readonly maxResultBytes?: number;
  readonly retainedLimit?: number;
}

/** Release callback for one paused job. */
type Release = (value: DeepReadonly<RenderedResult>) => void;

/** A deferred job body with a release handle. */
interface DeferredRun {
  readonly release: Release;
  readonly run: () => Promise<RenderedResult>;
}

/** A running job and its release handle. */
interface PausedJob {
  readonly job: JobStatus;
  readonly release: Release;
}

/**
 * Creates a job manager that is disposed with the test.
 *
 * @param dir - Job status directory.
 * @param extra - Optional cap overrides.
 * @returns The manager.
 */
export const jobManager = (dir: string, extra: DeepReadonly<JobCaps> = {}): JobManager => {
  const manager: JobManager = new JobManager({
    dir,
    ttlMs: magic60000,
    ...extra,
  });
  runtimeCleanups().push(async (): Promise<void> => await manager.dispose());
  return manager;
};

/**
 * Completes one job and returns its id.
 *
 * @param manager - Job manager.
 * @returns The completed job id.
 */
export const finished = async (manager: DeepReadonly<JobManager>): Promise<string> => {
  const job: JobStatus = await manager.start('stat', async (): Promise<RenderedResult> => {
    await Promise.resolve();
    return { content: 'ok', metadata: { ok: true } };
  });
  await manager.wait(job.id, magic1000);
  return job.id;
};

/**
 * Returns a deferred run function whose result the caller releases later.
 *
 * @returns The deferred run and its release handle.
 */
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

/**
 * Creates several deferred job bodies.
 *
 * @param count - Number of deferred bodies.
 * @returns The deferred bodies.
 */
export const deferredRuns = function deferredRuns(count: number): DeferredRun[] {
  return Array.from({ length: count }, (): DeferredRun => deferredRun());
};

/**
 * Starts a job that stays running until the test releases it.
 *
 * @param manager - Job manager.
 * @returns The running job and its release function.
 */
export const paused = async (manager: DeepReadonly<JobManager>): Promise<PausedJob> => {
  const deferred: DeferredRun = deferredRun();
  const job: JobStatus = await manager.start('cp', deferred.run);
  return { job, release: deferred.release };
};

/**
 * Splits settled results into values and reasons.
 *
 * @param results - Settled results.
 * @returns Fulfilled values and rejection reasons.
 */
export const splitSettled = (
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
  const result: { fulfilled: JobStatus[]; rejected: unknown[] } = { fulfilled, rejected };
  return result;
};

/**
 * Asserts that a job start is refused with a matching message.
 *
 * @param manager - Job manager.
 * @param pattern - Expected refusal message.
 * @returns Nothing.
 */
export const expectRefused = async function expectRefused(
  manager: DeepReadonly<JobManager>,
  pattern: DeepReadonly<RegExp>,
): Promise<void> {
  await expect(
    manager.start('stat', async (): Promise<RenderedResult> => {
      await Promise.resolve();
      return { content: 'ok', metadata: {} };
    }),
  ).rejects.toThrow(pattern);
};
