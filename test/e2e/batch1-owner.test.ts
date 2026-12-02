import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { chownTool } from "../../src/tools/chown.js";
import { ddTool } from "../../src/tools/dd.js";
import { syncTool } from "../../src/tools/sync.js";
import { defineToolCases, toolCase } from "../cases.js";
import { makeSandbox } from "../helpers.js";

const uid: number = process.getuid?.() ?? 0;
const gid: number = process.getgid?.() ?? 0;

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return makeSandbox("fs-batch1-owner-");
}

defineToolCases("chown", setup, [
  toolCase("changes owner and group recursively", chownTool, { paths: ["dir"], uid, gid, recursive: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "dir/sub"), { recursive: true });
      await fs.writeFile(path.join(root, "dir/a"), "a");
      await fs.writeFile(path.join(root, "dir/sub/b"), "b");
    },
    check: async (result, { root }) : Promise<void> => {
      const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(path.join(root, "dir/sub/b"));
      expect(Number(result.result.metadata.changed)).toBeGreaterThanOrEqual(4);
      expect(Number(stats.uid)).toBe(uid);
      expect(Number(stats.gid)).toBe(gid);
    },
  }),
  toolCase("uses names and preserves the missing id", chownTool, { paths: ["file"], user: String(uid) }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "file"), "x");
    },
    metadata: { uid, gid: null },
  }),
  toolCase("handles symlinks without dereferencing", chownTool, { paths: ["link"], group: String(gid), noDereference: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "file"), "x");
      await fs.symlink("file", path.join(root, "link"));
    },
    metadata: { changed: 1 },
    check: async (_result, { root }) : Promise<void> => {
      expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
    },
  }),
  toolCase("rejects a missing user and group", chownTool, { paths: ["file"] }, "invalid"),
  toolCase("rejects a user with a numeric uid", chownTool, { paths: ["file"], user: "x", uid: 1 }, "invalid"),
  toolCase("rejects a group with a numeric gid", chownTool, { paths: ["file"], group: "x", gid: 1 }, "invalid"),
]);

defineToolCases("sync and dd", setup, [
  toolCase("fsyncs files and directories", syncTool, { paths: [".", "a"] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "a"), "a");
    },
    metadata: { synced: 2 },
  }),
  toolCase("copies blocks with count", ddTool, { input: "in", output: "out", blockSize: 4, count: 2 }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "in"), "0123456789");
    },
    metadata: { bytes: 8, records: 2 },
    file: { path: "out", content: "01234567" },
  }),
  toolCase("copies blocks with skip", ddTool, { input: "in", output: "skip", blockSize: 4, skip: 1, count: 1 }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "in"), "0123456789");
    },
    file: { path: "skip", content: "4567" },
  }),
  toolCase("seeks over the output", ddTool, { input: "in", output: "seek", blockSize: 2, count: 1, seek: 1 }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "in"), "0123456789");
    },
    check: async (_result, { root }) : Promise<void> => {
      expect((await fs.readFile(path.join(root, "seek"))).subarray(0, 2)).toEqual(Buffer.alloc(2));
    },
  }),
  toolCase("prints block status", ddTool, { input: "in", blockSize: 4, count: 1, status: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "in"), "0123456789");
    },
    stdoutContains: "bytes copied",
  }),
  toolCase("copies stdin to stdout", ddTool, { blockSize: 2 }, { stdin: "abcdef", stdoutEquals: "abcdef" }),
  toolCase("rejects a missing block size", ddTool, {}, "invalid"),
]);
