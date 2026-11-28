/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs/promises";
import { Sandbox } from "../../src/core/sandbox.js";
import { killTool } from "../../src/tools/kill.js";
import { pgrepTool } from "../../src/tools/pgrep.js";
import { psTool } from "../../src/tools/ps.js";
import { makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];
const children: ChildProcess[] = [];

afterEach(async () : Promise<void> => {
  for (const child of (children.splice(0) as unknown as Iterable<ChildProcess>)) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : void => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once("exit", () : void => resolve());
    });
  }
  for (const root of (roots.splice(0) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<{ root: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-batch1-process-");
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

function sleeper(): ChildProcess {
  const child: ChildProcess = spawn(
                                "sleep",
                                ["60"],
                                { stdio: "ignore" },
                              );
  children.push(child);
  return child;
}

describe("ps", () : void => {
  it("lists the current process as a table and JSON", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const table: RunSpecResult<{ user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }> = await runSpec(
                                                                                                                                                                                                 psTool,
                                                                                                                                                                                                 { pids: [process.pid], noHeader: true },
                                                                                                                                                                                                 sb,
                                                                                                                                                                                               );
    expect(table.result.stdout.toString()).toContain(String(process.pid));
    expect(table.result.metadata.processes).toBe(1);

    const json: RunSpecResult<{ user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }> = await runSpec(
                                                                                                                                                                                                psTool,
                                                                                                                                                                                                { pids: [process.pid], format: "json" },
                                                                                                                                                                                                sb,
                                                                                                                                                                                              );
    const rows: Record<string, unknown>[] = JSON.parse(json.result.stdout.toString()) as Array<Record<string, unknown>>;
    expect(rows[0]).toMatchObject({ pid: process.pid });
    expect(String(rows[0]?.command)).toContain("node");
  });

  it("filters by user and command, sorts and limits", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const uid: string = String(process.getuid?.() ?? 0);
    const byUser: RunSpecResult<{ user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }> = await runSpec(
                                                                                                                                                                                                  psTool,
                                                                                                                                                                                                  {
                                                                                                                                                                                                    user: uid,
                                                                                                                                                                                                    limit: 1,
                                                                                                                                                                                                    noHeader: true,
                                                                                                                                                                                                  },
                                                                                                                                                                                                  sb,
                                                                                                                                                                                                );
    expect(byUser.result.metadata.processes).toBe(1);
    const byCommand: RunSpecResult<{ user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }> = await runSpec(
                                                                                                                                                                                                     psTool,
                                                                                                                                                                                                     {
                                                                                                                                                                                                       command: "node",
                                                                                                                                                                                                       pids: [process.pid],
                                                                                                                                                                                                       noHeader: true,
                                                                                                                                                                                                     },
                                                                                                                                                                                                     sb,
                                                                                                                                                                                                   );
    expect(byCommand.result.metadata.processes).toBe(1);
    const byRss: RunSpecResult<{ user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }> = await runSpec(
                                                                                                                                                                                                 psTool,
                                                                                                                                                                                                 {
                                                                                                                                                                                                   pids: [process.pid],
                                                                                                                                                                                                   sortBy: "rss",
                                                                                                                                                                                                   noHeader: true,
                                                                                                                                                                                                 },
                                                                                                                                                                                                 sb,
                                                                                                                                                                                               );
    expect(byRss.result.stdout.toString()).toContain(String(process.pid));
    const byStart: RunSpecResult<{ user?: string; command?: string; format?: "json" | "table"; noHeader?: boolean; limit?: number; pids?: number[]; sortBy?: "start" | "pid" | "rss"; }> = await runSpec(
                                                                                                                                                                                                   psTool,
                                                                                                                                                                                                   {
                                                                                                                                                                                                     pids: [process.pid],
                                                                                                                                                                                                     sortBy: "start",
                                                                                                                                                                                                     noHeader: true,
                                                                                                                                                                                                   },
                                                                                                                                                                                                   sb,
                                                                                                                                                                                                 );
    expect(byStart.result.stdout.toString()).toContain(String(process.pid));
    await expect(runSpec(
                   psTool,
                   { command: "[" },
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("pgrep and kill", () : void => {
  it("finds processes by command line", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const child: ChildProcess = sleeper();
    const found: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                             pgrepTool,
                                                                                                                                                                                             { pattern: "sleep 60", full: true },
                                                                                                                                                                                             sb,
                                                                                                                                                                                           );
    expect(found.result.stdout.toString().split("\n").filter(Boolean).map(Number)).toContain(child.pid);
    const count: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                             pgrepTool,
                                                                                                                                                                                             {
                                                                                                                                                                                               pattern: "sleep 60",
                                                                                                                                                                                               full: true,
                                                                                                                                                                                               count: true,
                                                                                                                                                                                             },
                                                                                                                                                                                             sb,
                                                                                                                                                                                           );
    expect(Number(count.result.stdout.toString().trim())).toBeGreaterThanOrEqual(1);
    const newest: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                              pgrepTool,
                                                                                                                                                                                              {
                                                                                                                                                                                                pattern: "sleep 60",
                                                                                                                                                                                                full: true,
                                                                                                                                                                                                newest: true,
                                                                                                                                                                                              },
                                                                                                                                                                                              sb,
                                                                                                                                                                                            );
    expect(newest.result.metadata.matched).toBe(1);
    const oldest: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                              pgrepTool,
                                                                                                                                                                                              {
                                                                                                                                                                                                pattern: "sleep 60",
                                                                                                                                                                                                full: true,
                                                                                                                                                                                                oldest: true,
                                                                                                                                                                                              },
                                                                                                                                                                                              sb,
                                                                                                                                                                                            );
    expect(oldest.result.metadata.matched).toBe(1);
    const delimiter: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                 pgrepTool,
                                                                                                                                                                                                 {
                                                                                                                                                                                                   pattern: "sleep",
                                                                                                                                                                                                   full: true,
                                                                                                                                                                                                   delimiter: " ",
                                                                                                                                                                                                 },
                                                                                                                                                                                                 sb,
                                                                                                                                                                                               );
    expect(delimiter.result.stdout.toString()).toContain(" ");
    const user: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                            pgrepTool,
                                                                                                                                                                                            {
                                                                                                                                                                                              pattern: "sleep 60",
                                                                                                                                                                                              full: true,
                                                                                                                                                                                              user: String(process.getuid?.() ?? 0),
                                                                                                                                                                                            },
                                                                                                                                                                                            sb,
                                                                                                                                                                                          );
    expect(user.result.metadata.matched).toBeGreaterThanOrEqual(1);
    const missing: RunSpecResult<{ user?: string; delimiter?: string; count?: boolean; ignoreCase?: boolean; full?: boolean; newest?: boolean; oldest?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                               pgrepTool,
                                                                                                                                                                                               { pattern: "definitely-not-running-xyz" },
                                                                                                                                                                                               sb,
                                                                                                                                                                                             );
    expect(missing.result.exitCode).toBe(1);
    await expect(runSpec(
                   pgrepTool,
                   { pattern: "[" },
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
    await expect(runSpec(
                   pgrepTool,
                   {
                     pattern: "x",
                     newest: true,
                     oldest: true,
                   },
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
  });

  it("supports dry runs and real signals", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const child: ChildProcess = sleeper();
    const dry: RunSpecResult<{ signal?: string; dryRun?: boolean; pids: number[]; }> = await runSpec(
                                                                                               killTool,
                                                                                               { pids: [child.pid as number], dryRun: true },
                                                                                               sb,
                                                                                             );
    expect(dry.result.stdout.toString()).toContain(`would signal ${child.pid}`);
    expect(child.exitCode).toBeNull();

    const terminated: RunSpecResult<{ signal?: string; dryRun?: boolean; pids: number[]; }> = await runSpec(
                                                                                                      killTool,
                                                                                                      { pids: [child.pid as number], signal: "TERM" },
                                                                                                      sb,
                                                                                                    );
    expect(terminated.result.metadata).toMatchObject({ signal: "TERM", dryRun: false });
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : ChildProcess => child.once("exit", () : void => resolve()));
    expect(child.exitCode !== null || child.signalCode !== null).toBe(true);

    await expect(runSpec(
                   killTool,
                   { pids: [999_999] },
                   sb),
                 ).rejects.toMatchObject({ code: "not-found" });
    await expect(runSpec(
                   killTool,
                   { pids: [1] },
                   sb),
                 ).rejects.toBeTruthy();
  });
});
