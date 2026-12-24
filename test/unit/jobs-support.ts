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

type FailingBody = () => Promise<never>;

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
export const hold = (): HeldResult => {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  const held: HeldResult = { promise: gate.promise, release: gate.resolve };
  return Object.freeze(held);
};

/** Rejects when the job signal aborts. */
export const abortOnSignal: (
  signal: DeepReadonly<AbortSignal>,
  message: string,
) => Promise<RenderedResult> = async function abortOnSignal(
  signal,
  message,
): Promise<RenderedResult> {
  const { promise, reject } = Promise.withResolvers<RenderedResult>();
  const onAbort = (): void => {
    reject(new Error(message));
  };
  signal.addEventListener(
    'abort',
    onAbort,
    { once: true },
  );
  return await promise;
};

/** Registers a temporary root for teardown. */
export const trackRoot = function trackRoot(dir: string): string {
  runtimeRoots().push(dir);
  return dir;
};

/** Registers a manager's disposal for teardown. */
export const track = (manager: DeepReadonly<JobManager>): void => {
  runtimeCleanups().push(async (): Promise<void> => await manager.dispose());
};

/** Builds a job body that resolves to a fixed result. */
export const immediate = function immediate(value: DeepReadonly<RenderedResult> = ok): () => Promise<RenderedResult> {
  return async (): Promise<RenderedResult> => {
    const resolved: RenderedResult = await Promise.resolve(value);
    return resolved;
  };
};

/** Creates a manager over a fresh temporary status directory. */
export const jobFixture = async function jobFixture(
  prefix: string,
  options: JobManagerOptions = {},
): Promise<JobFixture> {
  const root: string = await makeRoot(prefix);
  const manager: JobManager = new JobManager({ dir: trackRoot(root), ...options });
  track(manager);
  return { dir: root, manager };
};

/** Runs one immediate job to completion. */
export const settle = async function settle(
  manager: Readonly<DeepReadonly<JobManager>>,
  tool: string,
  timeoutMs: number = FINISH_TIMEOUT,
): Promise<JobWait> {
  const body = immediate();
  const { id }: JobStatus = await manager.start(tool, body);
  const outcome: JobWait = await manager.wait(id, timeoutMs);
  return { ...outcome };
};

/** Builds a job body that rejects with a message. */
export const failing: (message: string) => FailingBody = function failing(message: string): FailingBody {
  return async (): Promise<never> => {
    await Promise.resolve();
    const error: Error = new Error(message);
    throw error;
  };
};
