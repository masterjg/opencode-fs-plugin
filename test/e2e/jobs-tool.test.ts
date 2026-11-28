/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1.1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { JobManager } from "../../src/core/jobs.js";
import plugin from "../../src/index.js";
import {
  makePluginHarness,
  makeRoot,
  makeToolContext,
  pathExists,
  type FakeEditor,
} from "../helpers.js";

const roots: string[] = [];
const cleanups: Array<() => void> = [];

afterEach(async () : Promise<void> => {
  for (const cleanup of (((cleanups.splice(0) as unknown as Iterable<() => void>) as unknown as Iterable<() => void>) as unknown as Iterable<() => void>)) cleanup();
  for (const root of (((roots.splice(0) as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function load(): Promise<{ root: string } & ReturnType<typeof makePluginHarness>> {
  const root: string = await makeRoot("fs-jobs-plugin-");
  roots.push(root);
  const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, { jobDir: path.join(root, "jobs") });
  const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
  cleanups.push(cleanup);
  return { root, ...harness };
}

function tool(editor: FakeEditor, name: string): FakeEditor["tools"][number] {
  const found: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((item: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => item.name === name);
  if (!found) throw new Error(`missing tool: ${name}`);
  return found;
}

async function start(editor: FakeEditor, name: string, input: Record<string, unknown>): Promise<{ result: { content: string; metadata: Record<string, unknown>; }; payload: Record<string, unknown>; }> {
  const result: { content: string; metadata: Record<string, unknown>; } = (await tool(editor, name).execute({ ...input, background: true }, makeToolContext())) as {
    content: string;
    metadata: Record<string, unknown>;
  };
  return { result, payload: JSON.parse(result.content) };
}

describe("background fs jobs", () : void => {
  it("exposes background on every tool and registers fs.job", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    for (const item of (((editor.tools.filter((entry: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => entry.name !== "job") as unknown as Iterable<{ name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }>) as unknown as Iterable<{ name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }>) as unknown as Iterable<{ name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }>)) {
      expect(item.input.properties.background).toBeDefined();
    }
    expect(tool(editor, "job").options).toMatchObject({ namespace: "fs", permission: "fs_job" });
  });

  it("returns immediately, then waits for the job and returns its result", async () : Promise<void> => {
    const { root, editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const { result, payload }: { result: { content: string; metadata: Record<string, unknown>; }; payload: Record<string, unknown>; } = await start(
                                                                                                                                                editor,
                                                                                                                                                "mkdir",
                                                                                                                                                { path: "background", verbose: true },
                                                                                                                                              );
    expect(payload).toMatchObject({ tool: "mkdir", state: "running" });
    expect(result.metadata).toMatchObject({ ok: true, background: true, jobId: payload.jobId });
    expect(await pathExists(payload.statusPath)).toBe(true);

    const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } = tool(editor, "job");
    const waited: { content: string; metadata: Record<string, unknown>; } = (await job.execute({ id: payload.jobId, wait: true }, makeToolContext())) as {
      content: string;
      metadata: Record<string, unknown>;
    };
    expect(waited.content).toContain("Directory created");
    expect(waited.metadata).toMatchObject({
      ok: true,
      jobId: payload.jobId,
      state: "completed",
      timedOut: false,
    });
    expect(await pathExists(path.join(root, "background"))).toBe(true);

    const status: { state: string } = JSON.parse(
      ((await job.execute({ id: payload.jobId }, makeToolContext())) as { content: string }).content,
    );
    expect(status.state).toBe("completed");

    const listed: { jobs: Array<{ id: string }> } = JSON.parse(
      ((await job.execute({ list: true }, makeToolContext())) as { content: string }).content,
    );
    expect(listed.jobs.map((entry: { id: string }) : string => entry.id)).toContain(payload.jobId);

    const cancelled: { state: string } = JSON.parse(
      ((await job.execute({ id: payload.jobId, cancel: true }, makeToolContext())) as { content: string })
        .content,
    );
    expect(cancelled.state).toBe("completed");
  });

  it("times out, reports running state, and cancels a blocked job", async () : Promise<void> => {
    const { editor, context }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    let release!: () => void;
    const asserted: Promise<void> = new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : void => {
      context.permission.assert = (): Promise<void> =>
        new Promise<void>((done: (value: void | PromiseLike<void>) => void) : void => {
          release = done;
          resolve();
        });
    });

    const { payload }: { result: { content: string; metadata: Record<string, unknown>; }; payload: Record<string, unknown>; } = await start(
                                                                                                                                        editor,
                                                                                                                                        "mkdir",
                                                                                                                                        { path: "blocked" },
                                                                                                                                      );
    await asserted;
    const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } = tool(editor, "job");

    const timedOut: { state: string; timedOut: boolean } = JSON.parse(
      ((await job.execute({ id: payload.jobId, wait: true, timeoutMs: 1 }, makeToolContext())) as {
        content: string;
      }).content,
    );
    expect(timedOut).toMatchObject({ state: "running", timedOut: true });

    const running: { state: string } = JSON.parse(
      ((await job.execute({ id: payload.jobId }, makeToolContext())) as { content: string }).content,
    );
    expect(running.state).toBe("running");

    const cancelled: { state: string } = JSON.parse(
      ((await job.execute({ id: payload.jobId, cancel: true }, makeToolContext())) as {
        content: string;
      }).content,
    );
    expect(cancelled.state).toBe("running");

    release();
    const waited: { content: string; metadata: Record<string, unknown>; } = (await job.execute(
      { id: payload.jobId, wait: true, timeoutMs: 1000 },
      makeToolContext(),
    )) as { content: string; metadata: Record<string, unknown> };
    expect(waited.metadata).toMatchObject({ ok: false, state: "cancelled" });
  });

  it("returns a failed job status when the background tool fails", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const { payload }: { result: { content: string; metadata: Record<string, unknown>; }; payload: Record<string, unknown>; } = await start(
                                                                                                                                        editor,
                                                                                                                                        "mkdir",
                                                                                                                                        { path: "missing/child" },
                                                                                                                                      );
    const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } = tool(editor, "job");
    const waited: { content: string; metadata: Record<string, unknown>; } = (await job.execute(
      { id: payload.jobId, wait: true, timeoutMs: 1000 },
      makeToolContext(),
    )) as { content: string; metadata: Record<string, unknown> };
    const status: { state: string } = JSON.parse(waited.content);
    expect(status.state).toBe("failed");
    expect(status.error).toBeTruthy();
    expect(waited.metadata).toMatchObject({ ok: false, state: "failed" });
  });

  it("propagates non-FsError job control failures", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } = tool(editor, "job");
    const spy: Mock<(id: string, owner?: string) => JobStatus> = vi.spyOn(JobManager.prototype, "status").mockImplementation(() : never => {
      throw new Error("boom");
    });
    await expect(job.execute({ id: "job_x" }, makeToolContext())).rejects.toThrow("boom");
    spy.mockRestore();
  });

  it("rejects invalid job requests", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } = tool(editor, "job");
    const cases: ({ id?: never; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { list: boolean; id: string; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; wait: boolean; cancel: boolean; list?: never; timeoutMs?: never; } | { id: string; timeoutMs: number; list?: never; wait?: never; cancel?: never; })[] = [
      {},
      { id: "job_missing" },
      { list: true, id: "job_x" },
      { id: "job_x", wait: true, cancel: true },
      { id: "job_x", timeoutMs: 0 },
    ];
    for (const input of (((cases as unknown as Iterable<{ id?: never; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { list: boolean; id: string; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; wait: boolean; cancel: boolean; list?: never; timeoutMs?: never; } | { id: string; timeoutMs: number; list?: never; wait?: never; cancel?: never; }>) as unknown as Iterable<{ id?: never; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { list: boolean; id: string; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; wait: boolean; cancel: boolean; list?: never; timeoutMs?: never; } | { id: string; timeoutMs: number; list?: never; wait?: never; cancel?: never; }>) as unknown as Iterable<{ id?: never; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; list?: never; wait?: never; cancel?: never; timeoutMs?: never; } | { list: boolean; id: string; wait?: never; cancel?: never; timeoutMs?: never; } | { id: string; wait: boolean; cancel: boolean; list?: never; timeoutMs?: never; } | { id: string; timeoutMs: number; list?: never; wait?: never; cancel?: never; }>)) {
      const result: { content: string; metadata: Record<string, unknown>; } = (await job.execute(input, makeToolContext())) as {
        content: string;
        metadata: Record<string, unknown>;
      };
      expect(result.content).toMatch(/^ERROR:/);
    }
  });
});
