import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { FsError } from "../../src/core/errors.js";
import { JobManager } from "../../src/core/jobs.js";
import { makeRoot } from "../helpers.js";

const dirs: string[] = [];
const managers: JobManager[] = [];

afterEach(async () : Promise<void> => {
  const sourceManager: Iterable<JobManager> = managers.splice(0);
  for (const manager of sourceManager) manager.dispose();
  const sourceDir: Iterable<string> = dirs.splice(0);
  for (const dir of sourceDir) await fs.rm(dir, { recursive: true, force: true });
});

/**
 * Creates a job manager and its status directory.
 *
 * @returns {Promise<{ dir: string; manager: JobManager; }>}
 */
async function setup(): Promise<{ dir: string; manager: JobManager; }> {
  const dir: string = await makeRoot("fs-jobs-test-");
  dirs.push(dir);
  const manager: JobManager = new JobManager({ dir, ttlMs: 60_000 });
  managers.push(manager);
  return { dir, manager };
}

const ok: { content: string; metadata: { ok: boolean; }; } = { content: "ok", metadata: { ok: true } };

describe("JobManager", () : void => {
  it("starts a running job and writes its status file", async () : Promise<void> => {
    const { dir, manager }: { dir: string; manager: JobManager; } = await setup();
    /** @returns {void} */
    let release: (value: typeof ok) => void = (): void => {
      return;
    };
    const job: JobStatus = await manager.start(
      "cp",
      () : Promise<RenderedResult> => new Promise((resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void) : (value: RenderedResult | PromiseLike<RenderedResult>) => void => (release = resolve)),
    );
    expect(job.state).toBe("running");
    expect(manager.status(job.id).state).toBe("running");
    expect(manager.list()).toHaveLength(1);
    const status: { id: string; tool: string; state: string } = JSON.parse(await fs.readFile(path.join(dir, `${job.id}.json`), "utf8"));
    expect(status).toMatchObject({
      id: job.id,
      tool: "cp",
      state: "running",
    });
    release(ok);
    const waited: JobWait = await manager.wait(job.id, 1000);
    expect(waited).toMatchObject({ timedOut: false, result: ok });
    expect(waited.status.state).toBe("completed");
  });

  it("records failures and returns their error", async () : Promise<void> => {
    const { manager }: { dir: string; manager: JobManager; } = await setup();
    const job: JobStatus = await manager.start("grep", async () : Promise<never> => {
      throw new Error("boom");
    });
    const waited: JobWait = await manager.wait(job.id, 1000);
    expect(waited.timedOut).toBe(false);
    expect(waited.status.state).toBe("failed");
    expect(waited.status.error).toBe("boom");
    expect(waited.result).toBeUndefined();
  });

  it("cancels a running job through its signal", async () : Promise<void> => {
    const { manager }: { dir: string; manager: JobManager; } = await setup();
    let started!: () => void;
    const ready: Promise<void> = new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : (value: void | PromiseLike<void>) => void => (started = resolve));
    const job: JobStatus = await manager.start(
      "rm",
      (signal: AbortSignal) : Promise<RenderedResult> =>
        new Promise((_resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void, reject: (reason?: unknown) => void) : void => {
          started();
          signal.addEventListener(
            "abort",
            () : void => reject(new Error("aborted")),
            { once: true },
          );
        }),
    );
    await ready;
    expect(manager.cancel(job.id).state).toBe("running");
    const waited: JobWait = await manager.wait(job.id, 1000);
    expect(waited.status.state).toBe("cancelled");
    expect(waited.status.error).toBe("aborted");
  });

  it("does not cancel a completed job", async () : Promise<void> => {
    const { manager }: { dir: string; manager: JobManager; } = await setup();
    const job: JobStatus = await manager.start("stat", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok);
    const waited: JobWait = await manager.wait(job.id, 1000);
    expect(waited.status.state).toBe("completed");
    expect(manager.cancel(job.id).state).toBe("completed");
  });

  it("returns a timeout before the job finishes and can be waited again", async () : Promise<void> => {
    const { manager }: { dir: string; manager: JobManager; } = await setup();
    /** @returns {void} */
    let release: (value: typeof ok) => void = (): void => {
      return;
    };
    const job: JobStatus = await manager.start(
      "tar",
      () : Promise<RenderedResult> => new Promise((resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void) : (value: RenderedResult | PromiseLike<RenderedResult>) => void => (release = resolve)),
    );
    const timedOut: JobWait = await manager.wait(job.id, 10);
    expect(timedOut.timedOut).toBe(true);
    expect(timedOut.status.state).toBe("running");
    release(ok);
    const completed: JobWait = await manager.wait(job.id, 1000);
    expect(completed.timedOut).toBe(false);
    expect(completed.status.state).toBe("completed");
    expect(completed.result).toEqual(ok);
  });

  it("enforces the concurrency limit", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-jobs-limit-");
    dirs.push(dir);
    const manager: JobManager = new JobManager({ dir, limit: 1 });
    managers.push(manager);
    /** @returns {void} */
    let release: (value: typeof ok) => void = (): void => {
      return;
    };
    const first: JobStatus = await manager.start(
      "cp",
      () : Promise<RenderedResult> => new Promise((resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void) : (value: RenderedResult | PromiseLike<RenderedResult>) => void => (release = resolve)),
    );
    await expect(manager.start("cp", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok)).rejects.toMatchObject({ code: "busy" });
    release(ok);
    await manager.wait(first.id, 1000);
    const second: JobStatus = await manager.start("cp", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok);
    expect((await manager.wait(second.id, 1000)).status.state).toBe("completed");
  });

  it("reports a missing job", async () : Promise<void> => {
    const { manager }: { dir: string; manager: JobManager; } = await setup();
    expect(() : JobStatus => manager.status("missing")).toThrow(FsError);
    expect(() : JobStatus => manager.cancel("missing")).toThrow(FsError);
    await expect(manager.wait("missing", 10)).rejects.toMatchObject({ code: "not-found" });
  });

  it("fails to start when the status directory cannot be created", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-jobs-file-");
    dirs.push(dir);
    const file: string = path.join(dir, "not-a-dir");
    await fs.writeFile(file, "x");
    const manager: JobManager = new JobManager({ dir: file });
    managers.push(manager);
    await expect(manager.start("cp", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok)).rejects.toThrow();
    expect(manager.list()).toEqual([]);
  });

  it("reports an inaccessible status directory component", async () : Promise<void> => {
    const base: string = await makeRoot("fs-jobs-locked-");
    dirs.push(base);
    const locked: string = path.join(base, "locked");
    await fs.mkdir(locked);
    await fs.chmod(locked, 0o000);
    const manager: JobManager = new JobManager({ dir: path.join(locked, "jobs") });
    managers.push(manager);
    try {
      await expect(manager.start("cp", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok)).rejects.toMatchObject({ code: "access" });
      expect(manager.list()).toEqual([]);
    } finally {
      await fs.chmod(locked, 0o700);
    }
  });

  it("aborts a job that exceeds the running TTL", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-jobs-running-ttl-");
    dirs.push(dir);
    const manager: JobManager = new JobManager({ dir, ttlMs: 20 });
    managers.push(manager);
    const job: JobStatus = await manager.start(
      "cp",
      (signal: AbortSignal) : Promise<RenderedResult> =>
        new Promise((_resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void, reject: (reason?: unknown) => void) : void => {
          signal.addEventListener(
            "abort",
            () : void => reject(new Error("ttl")),
            { once: true },
          );
        }),
    );
    const waited: JobWait = await manager.wait(job.id, 1000);
    expect(waited.status.state).toBe("cancelled");
    expect(waited.status.error).toBe("ttl");
  });

  it("removes completed jobs and status files after the cleanup TTL", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-jobs-cleanup-");
    dirs.push(dir);
    const manager: JobManager = new JobManager({ dir, ttlMs: 20 });
    managers.push(manager);
    const job: JobStatus = await manager.start("stat", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok);
    await manager.wait(job.id, 1000);
    await new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 60));
    expect(manager.list()).toEqual([]);
    await expect(fs.access(path.join(dir, `${job.id}.json`))).rejects.toThrow();
  });

  it("lists jobs newest first and disposes running jobs", async () : Promise<void> => {
    const dir: string = await makeRoot("fs-jobs-list-");
    dirs.push(dir);
    let clock: number = 100;
    const manager: JobManager = new JobManager({
      dir,
      now: () : number => clock++,
      ttlMs: 60_000,
    });
    managers.push(manager);
    /** @returns {void} */
    let release: (value: typeof ok) => void = (): void => {
      return;
    };
    const first: JobStatus = await manager.start(
      "cp",
      () : Promise<RenderedResult> => new Promise((resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void) : (value: RenderedResult | PromiseLike<RenderedResult>) => void => (release = resolve)),
    );
    const second: JobStatus = await manager.start("stat", async () : Promise<{ content: string; metadata: { ok: boolean; }; }> => ok);
    expect(manager.list().map((job: JobStatus) : string => job.id)).toEqual([second.id, first.id]);
    let aborted: boolean = false;
    const original: { jobs: Map<string, { controller: AbortController; done: Promise<void>; }>; } = manager as unknown as {
      jobs: Map<string, { controller: AbortController; done: Promise<void> }>;
    };
    const running: { controller: AbortController; done: Promise<void>; } | undefined = original.jobs.get(first.id);
    running?.controller.signal.addEventListener("abort", () : boolean => (aborted = true));
    // Capture the completion promise before dispose clears the map: `execute`
    // writes the final status file after the job settles, so the fixture
    // cleanup must wait for that write instead of racing it.
    const done: Promise<void> = running?.done ?? Promise.resolve();
    manager.dispose();
    expect(aborted).toBe(true);
    expect(manager.list()).toEqual([]);
    release(ok);
    await done;
    expect(manager.list()).toEqual([]);
  });
});
