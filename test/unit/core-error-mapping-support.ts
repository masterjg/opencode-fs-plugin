import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { type Fault, type FaultRuntime, faultRuntime } from "./core-error-mapping-proxy.js";
import { JobManager, type JobStatus } from "../../src/core/jobs.js";
import { magic0, magic0o022, magic1, magic1000 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { expect } from "vitest";
import { makeRoot } from "../helpers.js";
import type { RenderedResult } from "../../src/core/format.js";
import { withRuntime } from "../../src/core/runtime.js";

export interface Case {
  readonly check: () => Promise<void>;
  readonly name: string;
}

export interface JobLimits {
  readonly retainedLimit?: number;
  readonly ttlMs?: number;
}

export interface JobBody {
  readonly body: (jobManager: DeepReadonly<JobManager>, jobDir: string) => Promise<void>;
  readonly options: JobLimits;
}

export const ok: RenderedResult = { content: "ok", metadata: { ok: true } };

/**
 * Builds the per-test runtime with mutable fault and root lists.
 *
 * @returns The fault-injection runtime.
 */
const testRuntime = function testRuntime(): FaultRuntime {
  return {
    clearTimeout: (handle: DeepReadonly<NodeJS.Timeout | undefined>): void => globalThis.clearTimeout(handle),
    env: { ...process.env },
    faults: [],
    fetch: globalThis.fetch,
    fs,
    homedir: os.homedir,
    now: Date.now,
    randomBytes: (size: number): Buffer => Buffer.alloc(size),
    roots: [],
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    tmpdir: os.tmpdir,
    umask: (): number => magic0o022,
  };
};

/**
 * Removes tracked temporary roots.
 *
 * @param roots - Root directories to remove.
 * @returns Resolves after removal.
 */
const dropRoots = async function dropRoots(roots: readonly string[]): Promise<void> {
  await eachSequential(roots, async (root: string): Promise<void> => {await fs.rm(root, { force: true, recursive: true });});
};

/**
 * Runs a test with the fault-injection runtime and cleans its roots.
 *
 * @param runTest - Test body.
 * @returns Resolves when the test and cleanup finish.
 */
export const aroundFaults = async function aroundFaults(runTest: () => Promise<void>): Promise<void> {
  const runtime: FaultRuntime = testRuntime();
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await dropRoots(runtime.roots);
  }
};

/**
 * Queues a filesystem fault for the active test.
 *
 * @param faults - Faults to append.
 */
export const inject = function inject(...faults: DeepReadonly<Fault[]>): void {
  faultRuntime().faults.push(...faults);
};

/**
 * Creates and tracks a temporary directory.
 *
 * @returns The temporary directory.
 */
export const track = function track(root: string): string {
  faultRuntime().roots.push(root);
  return root;
};

/**
 * Creates and tracks a temporary directory.
 *
 * @returns The temporary directory.
 */
export const scratch = async function scratch(): Promise<string> {
  return track(await makeRoot());
};

/**
 * Writes one fixture file inside a root.
 *
 * @param root - Fixture root.
 * @param entry - Relative name and content.
 * @returns The full file path.
 */
export const fixture = async function fixture(root: string, entry: readonly [string, string]): Promise<string> {
  const full: string = path.join(root, entry[magic0]);
  await fs.writeFile(full, entry[magic1]);
  return full;
};

/**
 * Injects a fault and asserts that an operation rejects with a matcher.
 *
 * @param setup - Fault, matcher, and operation.
 */
export const rejectAs = async function rejectAs({ fault, match, run }: DeepReadonly<{ fault: Fault; match: Record<string, unknown>; run: () => Promise<unknown> }>): Promise<void> {
  inject(fault);
  await expect(run()).rejects.toMatchObject(match);
};

/**
 * Injects a status-file removal failure for one job.
 *
 * @param job - Job whose status file cannot be removed.
 */
export const failStatusRemoval = function failStatusRemoval(job: JobStatus): void {
  inject({ code: "EACCES", op: "rm", path: job.statusPath });
};

/**
 * Starts a job and waits for it to settle.
 *
 * @param setup - Manager and tool name.
 * @returns The settled job status.
 */
export const settledJob = async function settledJob({ manager, tool }: DeepReadonly<{ manager: JobManager; tool: string }>): Promise<JobStatus> {
  const job: JobStatus = await manager.start(tool, async (): Promise<RenderedResult> => {
    await Promise.resolve();
    return ok;
  });
  await manager.wait(job.id, magic1000);
  return job;
};

/**
 * Runs a test body with a disposable job manager.
 *
 * @param setup - Job manager options and test body.
 */
export const withJobs = async function withJobs({ body, options }: DeepReadonly<JobBody>): Promise<void> {
  const jobDir: string = path.join(await scratch(), "jobs");
  const jobManager: JobManager = new JobManager({ dir: jobDir, ...options });
  try {
    await body(jobManager, jobDir);
  } finally {
    jobManager.dispose();
  }
};
