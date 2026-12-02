import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { cpioTool } from "../../src/tools/cpio.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { defineToolCases, toolCase } from "../cases.js";
import { makeSandbox, runSpec } from "../helpers.js";

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return makeSandbox("fs-batch1-pipe-");
}

defineToolCases("new pipe stages", setup, [
  toolCase("chains rev and tac", pipeTool, { input: "a\nb\n", stages: [{ tool: "rev" }, { tool: "tac" }] }, { stdoutEquals: "b\na\n" }),
  toolCase("chains nl and fold", pipeTool, { input: "a\nb\n", stages: [{ tool: "nl", args: { width: 2, separator: ":" } }, { tool: "fold", args: { width: 4 } }] }, { stdoutContains: " 1:a" }),
  toolCase("encodes base64", pipeTool, { input: "hello", stages: [{ tool: "base64", args: { wrap: 0 } }] }, { stdoutEquals: "aGVsbG8=\n" }),
  toolCase("decodes base64", pipeTool, { input: "aGVsbG8=", stages: [{ tool: "base64", args: { decode: true } }] }, { stdoutEquals: "hello" }),
  toolCase("dumps binary text through od and grep", pipeTool, { stages: [{ tool: "cat", args: { paths: ["data"] } }, { tool: "od", args: { width: 8 } }, { tool: "grep", args: { pattern: "hello" } }] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "data"), Buffer.from("hello\0world\n"));
    },
    stdoutContains: "hello",
  }),
  toolCase("extracts strings", pipeTool, { stages: [{ tool: "cat", args: { paths: ["data"] } }, { tool: "strings", args: { minLength: 5 } }] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "data"), Buffer.from("hello\0world\n"));
    },
    stdoutEquals: "hello\nworld\n",
  }),
  toolCase("feeds dd", pipeTool, { stages: [{ tool: "cat", args: { paths: ["source"] } }, { tool: "dd", args: { blockSize: 4, count: 1 } }] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "source"), "0123456789");
    },
    stdoutEquals: "0123",
  }),
  toolCase("feeds cpio", pipeTool, { stages: [{ tool: "cat", args: { paths: ["log"] } }, { tool: "cpio", args: { mode: "create", archive: "stream.cpio", member: "log" } }] }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "log"), "data\n");
    },
    check: async (_result, { sb }) : Promise<void> => {
      const list: Awaited<ReturnType<typeof runSpec>> = await runSpec(cpioTool, { mode: "list", archive: "stream.cpio" }, sb);
      expect(list.result.stdout.toString()).toBe("log\n");
    },
  }),
]);
