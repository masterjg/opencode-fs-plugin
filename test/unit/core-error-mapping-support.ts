import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { baseFaultRuntime, withFaultRuntime } from './fault-runtime.js';
import { type Fault, faultRuntime } from './fault-proxy.js';
import {
  JobManager,
  type JobManagerOptions,
  type JobStatus,
} from '../../src/core/jobs.js';
import {
  ONE,
  THOUSAND,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';

export { ok };
import type { RenderedResult } from '../../src/core/format.js';

export interface Case {
  readonly check: () => Promise<void>;
  readonly name: string;
}

export interface JobBody {
  readonly body: (jobManager: DeepReadonly<JobManager>, jobDir: string) => Promise<void>;
  readonly options: DeepReadonly<JobManagerOptions>;
}

interface SettleRequest {
  readonly manager: JobManager;
  readonly tool: string;
}

/** Registers the aroundEach hook that installs the fault runtime. */
export const aroundFaults = async (runTest: () => Promise<void>): Promise<void> => {
  await withFaultRuntime({
    runTest,
    runtime: baseFaultRuntime(globalThis.fetch),
  });
};

/** Builds one named injected case row. */
export const caseRow = (name: string, check: () => Promise<void>): Case => ({ check, name });

/** Queues filesystem faults for the active test. */
const inject = (...faults: readonly DeepReadonly<Fault>[]): void => {
  faultRuntime().faults.push(...faults);
};

const trackedRoot = async (): Promise<string> => {
  const root: string = await makeRoot();
  faultRuntime().roots.push(root);
  return root;
};

/** Creates a tracked temporary directory. */
export const scratch = trackedRoot;

/** Writes one fixture file inside a root. */
export const fixture = async (root: string, entry: readonly [string, string]): Promise<string> => {
  const full: string = path.join(root, entry[ZERO]);
  await fs.writeFile(full, entry[ONE]);
  return full;
};

interface RejectRequest {
  readonly fault: Fault;
  readonly match: Record<string, unknown>;
  readonly run: () => Promise<unknown>;
}

/** Injects a fault and asserts that an operation rejects with a matcher. */
export const rejectAs = async (request: DeepReadonly<RejectRequest>): Promise<void> => {
  const {
    fault,
    match,
    run,
  } = request;
  inject(fault);
  const outcome: Promise<unknown> = run();
  const failure: unknown = await outcome.then(
    (): unknown => '',
    (error: unknown): unknown => error,
  );
  expect(failure).toEqual(expect.objectContaining(match));
};

/** Injects one code fault by operation and path. */
export const injectOp = function injectOp(op: string, pathName: string, code: string = 'EACCES'): void {
  const entry = {
    code,
    op,
    path: pathName,
  };
  inject(entry);
};

/** Injects a status-file removal failure for one job. */
export const failStatusRemoval = (job: JobStatus): void => {
  const fault: Fault = { ...{ code: 'EACCES', op: 'rm' }, ...{ path: job.statusPath } };
  inject(fault);
};

/** Starts a job and waits for it to settle. */
export const settledJob = async ({ manager, tool }: DeepReadonly<SettleRequest>): Promise<JobStatus> => {
  const job: JobStatus = await manager.start(tool, async (): Promise<RenderedResult> => await Promise.resolve(ok));
  await manager.wait(job.id, THOUSAND);
  return job;
};

/** Disposes one job manager. */
const disposeJobManager = async function disposeJobManager(manager: DeepReadonly<JobManager>): Promise<void> {
  await manager.dispose();
};

/** Runs a test body with a disposable job manager. */
const withJobs = async ({ body, options }: DeepReadonly<JobBody>): Promise<void> => {
  const base: string = await scratch();
  const jobDir: string = path.join(base, 'jobs');
  const jobManager: JobManager = new JobManager({ dir: jobDir, ...options });
  try {
    await body(jobManager, jobDir);
  } finally {
    await disposeJobManager(jobManager);
  }
};

/** Builds one job case with a disposable manager. */
export const jobCase = (
  name: string,
  options: DeepReadonly<JobManagerOptions>,
  body: JobBody['body'],
): Case => caseRow(name, async (): Promise<void> => {
  await withJobs({ body, options });
});
