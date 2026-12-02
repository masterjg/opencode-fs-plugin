import { describe, expect, it, type Mock, vi } from "vitest";
import * as path from "node:path";
import { JobManager, type JobStatus } from "../../src/core/jobs.js";
import plugin from "../../src/index.js";
import {
  makePluginHarness,
  makeRoot,
  makeToolContext,
  pathExists,
  type FakeEditor,
  type FakePluginContext,
} from "../helpers.js";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";

/** One tool registered by the fake editor. */
type JobTool = FakeEditor["tools"][number];

/** The rendered envelope returned by every tool. */
interface JobEnvelope {
  content: string;
  metadata: Record<string, unknown>;
}

/** A plugin loaded with a ready job tool. */
interface JobRuntime {
  root: string;
  context: FakePluginContext;
  editor: FakeEditor;
  job: JobTool;
}

/**
 * Loads the plugin and starts it against a fresh sandbox root,
 * then returns its registered fs.job tool.
 *
 * @returns The loaded plugin runtime.
 */
async function loadJobs(): Promise<JobRuntime> {
  const prefix: string = "fs-jobs-plugin-";
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  const harness: ReturnType<typeof makePluginHarness> = makePluginHarness(root, { jobDir: path.join(root, "jobs") });
  const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
  runtimeCleanups().push(cleanup);
  const job: JobTool | undefined = harness.editor.tools.find((entry: JobTool) : boolean => entry.name === "job");
  if (job === undefined) throw new Error("missing tool: job");
  return { root, context: harness.context, editor: harness.editor, job };
}

/**
 * Resolves one tool by its registered name.
 *
 * @param editor - Editor holding the registered tools.
 * @param name - Registered tool name.
 * @returns The tool with that name.
 */
function toolNamed(editor: FakeEditor, name: string): JobTool {
  const hit: JobTool | undefined = editor.tools.find((entry: JobTool) : boolean => entry.name === name);
  if (hit === undefined) throw new Error(`missing tool: ${name}`);
  return hit;
}

/**
 * Invokes a tool with a fake tool context.
 *
 * @param tool - Tool to invoke.
 * @param input - Raw tool input.
 * @returns The rendered envelope.
 */
async function invoke(tool: JobTool, input: Record<string, unknown>): Promise<JobEnvelope> {
  const fake = makeToolContext();
  return (await tool.execute(input, fake)) as JobEnvelope;
}

/**
 * Reads the JSON payload of a rendered job response.
 *
 * @param envelope - Rendered job envelope.
 * @returns The parsed payload.
 */
function jobPayload<T>(envelope: JobEnvelope): T {
  return JSON.parse(envelope.content) as T;
}

/**
 * Starts a tool in the background and parses its start payload.
 *
 * @param editor - Editor holding the registered tools.
 * @param name - Background tool name.
 * @param input - Raw tool input.
 * @returns The envelope and parsed start payload.
 */
async function backgroundStart(editor: FakeEditor, name: string, input: Record<string, unknown>): Promise<{ result: JobEnvelope; payload: Record<string, unknown>; }> {
  const spec: JobTool = toolNamed(editor, name);
  const result: JobEnvelope = await invoke(spec, { ...input, background: true });
  return { result, payload: JSON.parse(result.content) as Record<string, unknown> };
}

/**
 * Registers one background-jobs case as a vitest test.
 */
function registerCase([name, run]: readonly [name: string, run: (runtime: JobRuntime) => Promise<void>]): void {
  it(name, async () : Promise<void> => {
    await run(await loadJobs());
  });
}

const JOB_CASES: readonly (readonly [name: string, run: (runtime: JobRuntime) => Promise<void>])[] = [
  ["exposes background on every tool and registers fs.job", async ({ editor, job }: JobRuntime) : Promise<void> => {
    const others: JobTool[] = editor.tools.filter((entry: JobTool) : boolean => entry.name !== "job");
    for (const spec of others) {
      expect(spec.input.properties.background).toBeDefined();
    }
    expect(job.options).toMatchObject({ namespace: "fs", permission: "fs_job" });
  }],
  ["returns immediately, then waits for the job and returns its result", async ({ root, editor, job }: JobRuntime) : Promise<void> => {
    const start = await backgroundStart(editor, "mkdir", { path: "background", verbose: true });
    expect(start.payload).toMatchObject({ tool: "mkdir", state: "running" });
    const metadata: Record<string, unknown> = start.result.metadata;
    expect(metadata).toMatchObject({
      ok: true,
      background: true,
      jobId: start.payload.jobId,
    });
    expect(await pathExists(start.payload.statusPath as string)).toBe(true);

    const waited: JobEnvelope = await invoke(job, { id: start.payload.jobId, wait: true });
    expect(waited.content).toContain("Directory created");
    expect(waited.metadata).toMatchObject({
      ok: true,
      jobId: start.payload.jobId,
      state: "completed",
      timedOut: false,
    });
    expect(await pathExists(path.join(root, "background"))).toBe(true);

    expect(jobPayload<{ state: string }>(await invoke(job, { id: start.payload.jobId })).state).toBe("completed");

    const listed: { jobs: { id: string }[] } = jobPayload(await invoke(job, { list: true }));
    expect(listed.jobs.map((entry: { id: string }) : string => entry.id)).toContain(start.payload.jobId);

    expect(jobPayload<{ state: string }>(await invoke(job, { id: start.payload.jobId, cancel: true })).state).toBe("completed");
  }],
  ["times out, reports running state, and cancels a blocked job", async ({ context, editor, job }: JobRuntime) : Promise<void> => {
    let release!: () => void;
    const asserted: Promise<void> = new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : void => {
      context.permission.assert = (): Promise<void> =>
        new Promise<void>((done: (value: void | PromiseLike<void>) => void) : void => {
          release = done;
          resolve();
        });
    });

    const start = await backgroundStart(editor, "mkdir", { path: "blocked" });
    await asserted;
    const timed = jobPayload<{ state: string; timedOut: boolean }>(await invoke(job, { id: start.payload.jobId, wait: true, timeoutMs: 1 }));
    expect(timed).toMatchObject({ state: "running", timedOut: true });

    expect(jobPayload<{ state: string }>(await invoke(job, { id: start.payload.jobId })).state).toBe("running");
    expect(jobPayload<{ state: string }>(await invoke(job, { id: start.payload.jobId, cancel: true })).state).toBe("running");

    release();
    const waited: JobEnvelope = await invoke(job, { id: start.payload.jobId, wait: true, timeoutMs: 1000 });
    expect(waited.metadata).toMatchObject({ ok: false, state: "cancelled" });
  }],
  ["returns a failed job status when the background tool fails", async ({ editor, job }: JobRuntime) : Promise<void> => {
    const { payload } = await backgroundStart(editor, "mkdir", { path: "missing/child" });
    const waited: JobEnvelope = await invoke(job, { id: payload.jobId, wait: true, timeoutMs: 1000 });
    const failed: { state: string; error?: unknown } = JSON.parse(waited.content) as { state: string; error?: unknown };
    expect(failed.state).toBe("failed");
    expect(failed.error).toBeTruthy();
    expect(waited.metadata).toMatchObject({ ok: false, state: "failed" });
  }],
  ["propagates non-FsError job control failures", async ({ job }: JobRuntime) : Promise<void> => {
    const spy: Mock<(id: string, owner?: string) => JobStatus> = vi.spyOn(JobManager.prototype, "status").mockImplementation(() : never => {
      throw new Error("boom");
    });
    await expect(job.execute({ id: "job_x" }, makeToolContext())).rejects.toThrow("boom");
    spy.mockRestore();
  }],
  ["rejects invalid job requests", async ({ job }: JobRuntime) : Promise<void> => {
    const invalid: Record<string, unknown>[] = [
      {},
      { id: "job_missing" },
      { list: true, id: "job_x" },
      { id: "job_x", wait: true, cancel: true },
      { id: "job_x", timeoutMs: 0 },
    ];
    for (const input of invalid) {
      expect((await invoke(job, input)).content).toMatch(/^ERROR:/);
    }
  }],
];

describe("background fs jobs", () : void => {
  JOB_CASES.forEach(registerCase);
});
