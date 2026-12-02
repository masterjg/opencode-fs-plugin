import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { FsError } from "../../src/core/errors.js";
import type { RenderedResult } from "../../src/core/format.js";
import {
  JobManager,
  type JobManagerOptions,
  type JobStatus,
  type JobWait,
} from "../../src/core/jobs.js";
import { makeRoot } from "../helpers.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";

const FINISH_TIMEOUT: number = 1000;
const ok: RenderedResult = { content: "ok", metadata: { ok: true } };

/** A job result that the test releases explicitly. */
interface HeldResult {
  promise: Promise<RenderedResult>;
  release: (value: RenderedResult | PromiseLike<RenderedResult>) => void;
}

/** A manager plus the status directory it writes to. */
interface JobFixture {
  dir: string;
  manager: JobManager;
}

/**
 * Creates a promise that stays pending until the test releases it.
 *
 * @returns The pending promise and its release function.
 */
function hold(): HeldResult {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  const held: HeldResult = { promise: gate.promise, release: gate.resolve };
  return held;
}

/**
 * Rejects when the job signal aborts.
 *
 * @param signal - Cancellation signal supplied by the manager.
 * @param message - Rejection message.
 * @returns A promise that never resolves.
 */
function abortOnSignal(signal: AbortSignal, message: string): Promise<RenderedResult> {
  const rejection: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  signal.addEventListener("abort", () : void => { rejection.reject(new Error(message)); }, { once: true });
  return rejection.promise;
}

/**
 * Registers a temporary root for teardown.
 *
 * @param dir - Temporary root.
 * @returns The same root.
 */
function trackRoot(dir: string): string {
  runtimeRoots().push(dir);
  return dir;
}

/**
 * Registers a manager's disposal for teardown.
 *
 * @param manager - Manager to dispose.
 * @returns Nothing.
 */
function track(manager: JobManager): void {
  runtimeCleanups().push(manager.dispose.bind(manager));
}

/**
 * Creates a manager over a fresh temporary status directory.
 *
 * @param prefix - Temporary directory prefix.
 * @param options - Manager limits and clock.
 * @returns The directory and its manager.
 */
const jobFixture = async (prefix: string, options: JobManagerOptions = {}) : Promise<JobFixture> => {
  const root: string = await makeRoot(prefix);
  const manager: JobManager = new JobManager({ dir: trackRoot(root), ...options });
  track(manager);
  return { dir: root, manager };
};

/**
 * Runs one immediate job to completion.
 *
 * @param manager - Manager to start the job on.
 * @param tool - Tool name recorded for the job.
 * @param timeoutMs - Wait deadline in milliseconds.
 * @returns The completed wait result.
 */
async function settle(manager: JobManager, tool: string, timeoutMs: number = FINISH_TIMEOUT): Promise<JobWait> {
  return manager.start(tool, async () : Promise<RenderedResult> => ok).then(async (job: JobStatus) : Promise<JobWait> => manager.wait(job.id, timeoutMs));
}

const CASES = new Map<string, () => Promise<void>>([
  ["starts a running job and writes its status file", async () : Promise<void> => { const fixture: JobFixture = await jobFixture("fs-jobs-test-", { ttlMs: 60_000 }); const gate: HeldResult = hold(); const job: JobStatus = await fixture.manager.start("cp", () : Promise<RenderedResult> => gate.promise); expect(job.state).toBe("running"); expect(fixture.manager.status(job.id).state).toBe("running"); expect(fixture.manager.list()).toHaveLength(1); const status: { id: string; tool: string; state: string; } = JSON.parse(await fs.readFile(path.join(fixture.dir, `${job.id}.json`), "utf8")); expect(status).toMatchObject({ id: job.id, tool: "cp", state: "running" }); gate.release(ok); const waited: JobWait = await fixture.manager.wait(job.id, FINISH_TIMEOUT); expect(waited).toMatchObject({ timedOut: false, result: ok }); expect(waited.status.state).toBe("completed"); }],
  ["records failures and returns their error", async () : Promise<void> => { const manager: JobManager = (await jobFixture("fs-jobs-test-")).manager; const job: JobStatus = await manager.start("grep", async () : Promise<never> => { throw new Error("boom"); }); const waited: JobWait = await manager.wait(job.id, FINISH_TIMEOUT); expect(waited).toMatchObject({ timedOut: false, status: { state: "failed", error: "boom" } }); expect(waited.result).toBeUndefined(); }],
  ["cancels a running job through its signal", async () : Promise<void> => { const { manager }: JobFixture = await jobFixture("fs-jobs-test-"); const job: JobStatus = await manager.start("rm", (signal: AbortSignal) : Promise<RenderedResult> => abortOnSignal(signal, "aborted")); expect(manager.cancel(job.id).state).toBe("running"); const waited: JobWait = await manager.wait(job.id, FINISH_TIMEOUT); expect(waited.status).toMatchObject({ state: "cancelled", error: "aborted" }); }],
  ["does not cancel a completed job", async () : Promise<void> => { const fixture = await jobFixture("fs-jobs-test-"); const settled: JobWait = await settle(fixture.manager, "stat"); expect(settled.status.state).toBe("completed"); expect(fixture.manager.cancel(settled.status.id).state).toBe("completed"); }],
  ["returns a timeout before the job finishes and can be waited again", async () : Promise<void> => { const { manager } = await jobFixture("fs-jobs-test-", {}); const gate: HeldResult = hold(); const job: JobStatus = await manager.start("tar", () : Promise<RenderedResult> => gate.promise); const before: JobWait = await manager.wait(job.id, 10); expect(before).toMatchObject({ timedOut: true, status: { state: "running" } }); gate.release(ok); const after: JobWait = await manager.wait(job.id, FINISH_TIMEOUT); expect(after.timedOut).toBe(false); expect(after.status.state).toBe("completed"); expect(after.result).toEqual(ok); }],
  ["enforces the concurrency limit", async () : Promise<void> => { const gate: HeldResult = hold(); const { manager }: JobFixture = await jobFixture("fs-jobs-limit-", { limit: 1 }); const first: JobStatus = await manager.start("cp", () : Promise<RenderedResult> => gate.promise); const blocked: Promise<JobStatus> = manager.start("cp", async () : Promise<RenderedResult> => ok); await expect(blocked).rejects.toMatchObject({ code: "busy" }); gate.release(ok); await manager.wait(first.id, FINISH_TIMEOUT); const second: JobWait = await settle(manager, "cp"); expect(second.status.state).toBe("completed"); }],
  ["reports a missing job", async () : Promise<void> => { const manager = (await jobFixture("fs-jobs-test-", {})).manager; expect(() : JobStatus => manager.status("missing")).toThrow(FsError); expect(() : JobStatus => manager.cancel("missing")).toThrow(FsError); const missing: Promise<JobWait> = manager.wait("missing", 10); await expect(missing).rejects.toMatchObject({ code: "not-found" }); }],
  ["fails to start when the status directory cannot be created", async () : Promise<void> => { const dir: string = trackRoot(await makeRoot("fs-jobs-file-")); const file: string = `${dir}/not-a-dir`; await fs.writeFile(file, "x"); const manager: JobManager = new JobManager({ dir: file }); track(manager); const rejected: Promise<JobStatus> = manager.start("cp", async () : Promise<RenderedResult> => ok); await expect(rejected).rejects.toThrow(); expect(manager.list()).toEqual([]); }],
  ["reports an inaccessible status directory component", async () : Promise<void> => { const base: string = await makeRoot("fs-jobs-locked-"); runtimeRoots().push(base); const locked: string = path.join(base, "locked"); await fs.mkdir(locked); await fs.chmod(locked, 0o000); const manager: JobManager = new JobManager({ dir: path.join(locked, "jobs") }); track(manager); try { await expect(manager.start("cp", async () : Promise<RenderedResult> => ok)).rejects.toMatchObject({ code: "access" }); expect(manager.list()).toEqual([]); } catch (error: unknown) { await fs.chmod(locked, 0o700); throw error; } await fs.chmod(locked, 0o700); }],
  ["aborts a job that exceeds the running TTL", async () : Promise<void> => { const active: JobManager = (await jobFixture("fs-jobs-running-ttl-", { ttlMs: 20 })).manager; const job: JobStatus = await active.start("cp", (signal: AbortSignal) : Promise<RenderedResult> => abortOnSignal(signal, "ttl")); const outcome: JobWait = await active.wait(job.id, FINISH_TIMEOUT); expect(outcome.status.state).toBe("cancelled"); expect(outcome.status.error).toBe("ttl"); }],
  ["removes completed jobs and status files after the cleanup TTL", async () : Promise<void> => { const { dir, manager }: JobFixture = await jobFixture("fs-jobs-cleanup-", { ttlMs: 20 }); const settled: JobWait = await settle(manager, "stat"); const jobId: string = settled.status.id; await new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 60)); expect(manager.list()).toEqual([]); await expect(fs.access(path.join(dir, `${jobId}.json`))).rejects.toThrow(); }],
  ["lists jobs newest first and disposes running jobs", async () : Promise<void> => { let clock: number = 100; const dir: string = trackRoot(await makeRoot("fs-jobs-list-")); const manager: JobManager = new JobManager({ dir, now: () : number => clock++, ttlMs: 60_000 }); track(manager); const gate: HeldResult = hold(); const first: JobStatus = await manager.start("cp", () : Promise<RenderedResult> => gate.promise); const second: JobStatus = await manager.start("stat", async () : Promise<RenderedResult> => ok); expect(manager.list().map((job: JobStatus) : string => job.id)).toEqual([second.id, first.id]); let aborted: boolean = false; const original: { jobs: Map<string, { controller: AbortController; done: Promise<void>; }>; } = manager as unknown as { jobs: Map<string, { controller: AbortController; done: Promise<void> }>; }; const running: { controller: AbortController; done: Promise<void>; } | undefined = original.jobs.get(first.id); running?.controller.signal.addEventListener("abort", () : void => { aborted = true; }); const done: Promise<void> = running?.done ?? Promise.resolve(); manager.dispose(); expect(aborted).toBe(true); expect(manager.list()).toEqual([]); gate.release(ok); await done; expect(manager.list()).toEqual([]); }],
]);

describe("JobManager", () : void => {
  it.each([...CASES])("%s", (_name: string, run: () => Promise<void>) : Promise<void> => run());
});
