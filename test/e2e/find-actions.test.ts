import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { findTool } from "../../src/tools/find.js";
import { defineToolCases, toolCase, type CaseContext } from "../cases.js";
import { makeRoot, pathExists, runSpec, type RunSpecResult } from "../helpers.js";
import { runtimeEnv, runtimeRoots } from "../setup-runtime.js";

describe("find actions", () : void => {
  it("requires recursive for a matched directory", async () : Promise<void> => {
    const { root, sb }: CaseContext = await setup();
    const pending: Promise<RunSpecResult<unknown>> = runSpec(findTool, { paths: ["dir"], name: "sub", action: "delete" }, sb);
    await expect(pending).rejects.toMatchObject({ code: "not-file" });
    expect(await pathExists(path.join(root, "dir", "sub"))).toBe(true);
  });
});

defineToolCases("find actions", setup, [
  toolCase("deletes matching files and asserts fs_rm", findTool, { paths: ["dir"], name: "*.txt", action: "delete" }, {
    metadata: { found: 3, action: "delete" },
    exists: [{ path: "dir/a.txt", value: false }, { path: "dir/sub/nested.txt", value: false }, { path: "dir/c.log", value: true }],
    check: (result: RunSpecResult<never>): void => {
      expect((result.result.metadata?.removed as string[]).map((entry: string): string => path.basename(entry)).sort()).toEqual(["a.txt", "b.txt", "nested.txt"]);
      expectRequested(result, "fs_rm");
    },
  }),
  toolCase("deletes a matched directory recursively", findTool, { paths: ["dir"], name: "sub", action: "delete", recursive: true }, {
    metadata: { found: 1, action: "delete" },
    exists: [{ path: "dir/sub", value: false }],
  }),
  toolCase("never deletes the starting directory itself", findTool, { paths: ["dir"], action: "delete", recursive: true }, {
    metadata: { action: "delete" },
    exists: [{ path: "dir", value: true }],
    check: async (_result: RunSpecResult<never>, { root }: CaseContext): Promise<void> => {
      expect(await fs.readdir(path.join(root, "dir"))).toEqual([]);
    },
  }),
  toolCase("can delete a starting file", findTool, { paths: ["single.txt"], name: "single.txt", action: "delete" }, {
    before: async ({ root }: CaseContext): Promise<void> => { await fs.writeFile(path.join(root, "single.txt"), "one\n"); },
    exists: [{ path: "single.txt", value: false }],
  }),
  toolCase("returns empty success when nothing matches: delete", findTool, { paths: ["dir"], name: "none", action: "delete" }, {
    metadata: { found: 0, action: "delete", removed: [] },
  }),
  toolCase("returns empty success when nothing matches: trash", findTool, { paths: ["dir"], name: "none", action: "trash" }, {
    metadata: { found: 0, action: "trash", trashed: [] },
  }),
  toolCase("rejects incompatible action combinations: delete with printf", findTool, { paths: ["dir"], action: "delete", printf: "%p\n" }, "invalid"),
  toolCase("rejects incompatible action combinations: delete with print0", findTool, { paths: ["dir"], action: "delete", print0: true }, "invalid"),
  toolCase("rejects incompatible action combinations: recursive without an action", findTool, { paths: ["dir"], recursive: true }, "invalid"),
  toolCase("trashes matching files and asserts fs_trash", findTool, { paths: ["dir"], name: "a.txt", action: "trash" }, {
    metadata: { found: 1, action: "trash" },
    exists: [{ path: "dir/a.txt", value: false }],
    before: ({ root }: CaseContext): void => { runtimeEnv().XDG_DATA_HOME = path.join(root, "data"); },
    check: async (result: RunSpecResult<never>, { root }: CaseContext): Promise<void> => {
      expectRequested(result, "fs_trash");
      expect(await fs.readdir(path.join(root, "data/Trash/files"))).toEqual(["a.txt"]);
      expect((result.result.metadata?.trashed as string[]).map((entry: string): string => path.basename(entry))).toEqual(["a.txt"]);
    },
  }),
]);

/**
 * Asserts that a run requested a permission action.
 *
 * @param result - Completed run with recorded requests.
 * @param action - Expected permission action.
 */
function expectRequested(result: RunSpecResult<never>, action: string): void {
  expect(result.requests.some((request: PermissionAssertInput): boolean => request.action === action)).toBe(true);
}

/**
 * Creates a sandbox with the find action fixture tree.
 *
 * @returns The shared fixture context.
 */
async function setup(): Promise<CaseContext> {
  const root: string = await makeRoot("fs-find-actions-");
  const dir: string = path.join(root, "dir");
  runtimeRoots().push(root);
  await fs.mkdir(path.join(dir, "sub"), { recursive: true });
  await fs.writeFile(path.join(dir, "a.txt"), "a\n");
  await fs.writeFile(path.join(dir, "b.txt"), "b\n");
  await fs.writeFile(path.join(dir, "c.log"), "c\n");
  await fs.writeFile(path.join(dir, "sub", "nested.txt"), "nested\n");
  return { root, sb: await Sandbox.create(root) };
}
