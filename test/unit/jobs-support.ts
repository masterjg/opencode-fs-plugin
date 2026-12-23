import {
  JobManager,
  type JobManagerOptions,
  type JobStatus,
  type JobWait,
} from '../../src/core/jobs.js';
import {
  runtimeCleanups,
  runtimeRoots,
} from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
import type { RenderedResult } from '../../src/core/format.js';

export const FINISH_TIMEOUT: number = 1000;

/** A job result that the test releases explicitly. */
export interface HeldResult {
  promise: Promise<RenderedResult>;
  release: (value: DeepReadonly<RenderedResult | PromiseLike<RenderedResult>>) => void;
}

/** A manager plus the status directory it writes to. */
export interface JobFixture {
  dir: string;
  manager: JobManager;
}

/** Creates a promise that stays pending until the test releases it. */
export const hold = function hold(): HeldResult {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  const held: HeldResult = { promise: gate.promise, release: gate.resolve };
  return held;
};

/** Rejects when the job signal aborts. */
export const abortOnSignal = async function abortOnSignal(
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

/** Registers a temporary root for teardown. */
export const trackRoot = function trackRoot(dir: string): string {
  runtimeRoots().push(dir);
  return dir;
};

/** Registers a manager's disposal for teardown. */
export const track = function track(manager: DeepReadonly<JobManager>): void {
  runtimeCleanups().push(manager.dispose.bind(manager));
};

/** Creates a manager over a fresh temporary status directory. */
export const jobFixture = async (prefix: string, options: JobManagerOptions = {}): Promise<JobFixture> => {
  const root: string = await makeRoot(prefix);
  const manager: JobManager = new JobManager({ dir: trackRoot(root), ...options });
  track(manager);
  const fixture: JobFixture = { dir: root, manager };
  return fixture;
};

/** Runs one immediate job to completion. */
export const settle = async (
  manager: DeepReadonly<JobManager>,
  tool: string,
  timeoutMs: number = FINISH_TIMEOUT,
): Promise<JobWait> => await manager.start(tool, async (): Promise<RenderedResult> => {
  await Promise.resolve();
  return ok;
}).then(async (job: JobStatus): Promise<JobWait> => await manager.wait(job.id, timeoutMs));
