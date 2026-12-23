import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  type Fault,
  type FaultRuntime,
  faultRuntime,
} from './fault-proxy.js';
import {
  JobManager,
  type JobManagerOptions,
  type JobStatus,
} from '../../src/core/jobs.js';
import {
  magic0,
  magic0o022,
  magic1,
  magic1000,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { makeRoot } from '../helpers.js';
import { ok } from './result-fixture.js';
export { ok };
import type { RenderedResult } from '../../src/core/format.js';
import { withRuntime } from '../../src/core/runtime.js';

export interface Case {
  readonly check: () => Promise<void>;
  readonly name: string;
}

export interface JobBody {
  readonly body: (jobManager: DeepReadonly<JobManager>, jobDir: string) => Promise<void>;
  readonly options: DeepReadonly<JobManagerOptions>;
}

/** Builds the per-test runtime with mutable fault and root lists. */
const testRuntime = (): FaultRuntime => ({
  clearTimeout: (handle: DeepReadonly<NodeJS.Timeout | undefined>): void => globalThis.clearTimeout(handle),
  env: { ...process.env },
  faults: [],
  fetch: globalThis.fetch,
  fetchResponses: [],
  fs,
  homedir: os.homedir,
  now: Date.now,
  randomBytes: (size: number): Buffer => Buffer.alloc(size),
  roots: [],
  setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
  tmpdir: os.tmpdir,
  umask: (): number => magic0o022,
});

/** Removes tracked temporary roots. */
const dropRoots = async (roots: readonly string[]): Promise<void> => {
  await eachSequential(roots, async (root: string): Promise<void> => {
    await fs.rm(root, { force: true, recursive: true });
  });
};

/** Registers the aroundEach hook that installs the fault runtime. */
export const aroundFaults = async (runTest: () => Promise<void>): Promise<void> => {
  const runtime: FaultRuntime = testRuntime();
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await dropRoots(runtime.roots);
  }
};

/** Queues filesystem faults for the active test. */
export const inject = (...faults: readonly DeepReadonly<Fault>[]): void => {
  faultRuntime().faults.push(...faults);
};

const track = (root: string): string => {
  faultRuntime().roots.push(root);
  return root;
};

/** Creates a tracked temporary directory. */
export const scratch = async (): Promise<string> => track(await makeRoot());

/** Writes one fixture file inside a root. */
export const fixture = async (root: string, entry: readonly [string, string]): Promise<string> => {
  const full: string = path.join(root, entry[magic0]);
  await fs.writeFile(full, entry[magic1]);
  return full;
};

/** Injects a fault and asserts that an operation rejects with a matcher. */
export const rejectAs = async ({
  fault,
  match,
  run,
}: DeepReadonly<{
  fault: Fault;
  match: Record<string, unknown>;
  run: () => Promise<unknown>;
}>): Promise<void> => {
  inject(fault);
  await expect(run()).rejects.toMatchObject(match);
};

/** Injects a status-file removal failure for one job. */
export const failStatusRemoval = (job: JobStatus): void => {
  inject({
    code: 'EACCES',
    op: 'rm',
    path: job.statusPath,
  });
};

/** Starts a job and waits for it to settle. */
export const settledJob = async ({
  manager,
  tool,
}: DeepReadonly<{ manager: JobManager; tool: string }>): Promise<JobStatus> => {
  const job: JobStatus = await manager.start(tool, async (): Promise<RenderedResult> => {
    await Promise.resolve();
    return ok;
  });
  await manager.wait(job.id, magic1000);
  return job;
};

/** Runs a test body with a disposable job manager. */
export const withJobs = async function withJobs({ body, options }: DeepReadonly<JobBody>): Promise<void> {
  const jobDir: string = path.join(await scratch(), 'jobs');
  const jobManager: JobManager = new JobManager({ dir: jobDir, ...options });
  try {
    await body(jobManager, jobDir);
  } finally {
    await jobManager.dispose();
  }
};
