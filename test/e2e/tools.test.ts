import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { mkdirTool } from "../../src/tools/mkdir.js";
import { rmdirTool } from "../../src/tools/rmdir.js";
import { rmTool } from "../../src/tools/rm.js";
import { defineToolCases, toolCase } from "../cases.js";
import { makeSandbox } from "../helpers.js";

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return makeSandbox();
}

defineToolCases("mkdir", setup, [
  toolCase("creates a directory and defaults to non-recursive", mkdirTool, { path: "one" }, {
    exists: [{ path: "one", value: true }],
  }),
  toolCase("refuses missing parents without parents: true", mkdirTool, { path: "a/b" }, "not-found"),
  toolCase("creates parents, applies mode and reports verbose output", mkdirTool, { path: "a/b", parents: true, mode: "700", verbose: true }, {
    stdoutContains: "Directory created",
    check: async (_result, { root }) : Promise<void> => {
      const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(path.join(root, "a/b"));
      expect(stats.mode & 0o777).toBe(0o700);
    },
  }),
  toolCase("treats existing directories as a no-op with parents", mkdirTool, { path: "one", parents: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "one"));
    },
    metadata: { created: false },
  }),
  toolCase("rejects existing files", mkdirTool, { path: "file" }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "file"), "x");
    },
    error: "exists",
  }),
  toolCase("rejects existing directories without parents", mkdirTool, { path: "dir" }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "dir"));
    },
    error: "exists",
  }),
  toolCase("asks for permission before creating", mkdirTool, { path: "one" }, {
    check: (result) : void => {
      expect(result.requests).toHaveLength(1);
      expect(result.requests[0]).toMatchObject({ action: "fs_mkdir", resources: ["one"] });
    },
  }),
]);

defineToolCases("rmdir", setup, [
  toolCase("removes empty directories and reports verbose output", rmdirTool, { paths: ["empty"], verbose: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "empty"));
    },
    stdoutContains: "Directory removed",
    exists: [{ path: "empty", value: false }],
  }),
  toolCase("rejects files", rmdirTool, { paths: ["file"] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "file"), "x");
    },
    error: "not-directory",
  }),
  toolCase("rejects symlinks", rmdirTool, { paths: ["link"] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "file"), "x");
      await fs.symlink(path.join(root, "file"), path.join(root, "link"));
    },
    error: "not-directory",
  }),
  toolCase("rejects non-empty directories", rmdirTool, { paths: ["full"] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "full"));
      await fs.writeFile(path.join(root, "full/file"), "x");
    },
    error: "not-empty",
  }),
  toolCase("ignores non-empty directories when asked", rmdirTool, { paths: ["full"], ignoreNonEmpty: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "full"));
      await fs.writeFile(path.join(root, "full/file"), "x");
    },
    metadata: { removed: [] },
  }),
  toolCase("removes parents up to the sandbox root", rmdirTool, { paths: ["a/b/c"], parents: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "a/b/c"), { recursive: true });
    },
    metadata: { removed: ["a/b/c", "a/b", "a"] },
    exists: [{ path: "a", value: false }],
  }),
  toolCase("stops parent removal at a non-empty parent", rmdirTool, { paths: ["a/b"], parents: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "a/b"), { recursive: true });
      await fs.writeFile(path.join(root, "a/keep"), "x");
    },
    metadata: { removed: ["a/b"] },
  }),
]);

defineToolCases("rm", setup, [
  toolCase("removes files and symlinks without touching link targets", rmTool, { paths: ["file", "link"], verbose: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "target"), "x");
      await fs.writeFile(path.join(root, "file"), "x");
      await fs.symlink(path.join(root, "target"), path.join(root, "link"));
    },
    exists: [{ path: "file", value: false }, { path: "link", value: false }, { path: "target", value: true }],
  }),
  toolCase("requires recursion for directories", rmTool, { paths: ["dir"] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "dir"));
    },
    error: "not-file",
  }),
  toolCase("removes empty directories with dir", rmTool, { paths: ["dir"], dir: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "dir"));
    },
    exists: [{ path: "dir", value: false }],
  }),
  toolCase("removes directory trees recursively", rmTool, { paths: ["tree"], recursive: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "tree/nested"), { recursive: true });
      await fs.writeFile(path.join(root, "tree/nested/file"), "x");
    },
    exists: [{ path: "tree", value: false }],
  }),
  toolCase("ignores missing paths with force", rmTool, { paths: ["missing"], force: true }, { metadata: { removed: [] } }),
  toolCase("reports missing paths without force", rmTool, { paths: ["missing"] }, "not-found"),
  toolCase("blocks the sandbox root even with force", rmTool, { paths: ["."], recursive: true, force: true }, "outside"),
]);
