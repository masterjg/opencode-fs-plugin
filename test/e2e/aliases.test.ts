import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { catTool } from "../../src/tools/cat.js";
import { cpTool } from "../../src/tools/cp.js";
import { findTool } from "../../src/tools/find.js";
import { grepTool } from "../../src/tools/grep.js";
import { hashTool } from "../../src/tools/hash.js";
import { lnTool } from "../../src/tools/ln.js";
import { lsTool } from "../../src/tools/ls.js";
import { mkdirTool } from "../../src/tools/mkdir.js";
import { mvTool } from "../../src/tools/mv.js";
import { sedTool } from "../../src/tools/sed.js";
import { statTool } from "../../src/tools/stat.js";
import { teeTool } from "../../src/tools/tee.js";
import { defineToolCases, toolCase } from "../cases.js";
import { makeSandbox } from "../helpers.js";

/**
 * Creates a sandbox with the alias fixture files.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const sandbox: { root: string; sb: Sandbox } = await makeSandbox("fs-alias-");
  await fs.writeFile(path.join(sandbox.root, "a.txt"), "hello\n");
  await fs.writeFile(path.join(sandbox.root, "g.txt"), "one\ntwo\n");
  return sandbox;
}

defineToolCases("singular path aliases", setup, [
  toolCase("stat accepts path", statTool, { path: "a.txt" }, { stdoutContains: "a.txt", metadata: { paths: ["a.txt"] } }),
  toolCase("stat rejects an empty path list", statTool, {}, "invalid"),
  toolCase("ls accepts path", lsTool, { path: "a.txt" }, { stdoutContains: "a.txt" }),
  toolCase("cat accepts path", catTool, { path: "a.txt" }, { stdoutEquals: "hello\n" }),
  toolCase("find accepts path", findTool, { path: ".", name: "a.txt" }, { stdoutContains: "a.txt" }),
  toolCase("tee accepts path with content", teeTool, { path: "new.txt", content: "new\n" }, { file: { path: "new.txt", content: "new\n" } }),
  toolCase("tee accepts content without paths", teeTool, { content: "pass\n" }, { stdoutEquals: "pass\n", metadata: { files: [] } }),
]);

defineToolCases("hash aliases", setup, [
  toolCase("accepts paths", hashTool, { paths: ["a.txt"] }, { stdoutMatches: /[0-9a-f]{64}/ }),
  toolCase("accepts path", hashTool, { path: "a.txt" }, { stdoutMatches: /[0-9a-f]{64}/ }),
  toolCase("accepts files", hashTool, { files: ["a.txt"] }, { stdoutMatches: /[0-9a-f]{64}/ }),
  toolCase("reads stdin when no files are given", hashTool, {}, { stdin: "hello\n", stdoutContains: "  -" }),
]);

defineToolCases("mkdir paths alias", setup, [
  toolCase("creates every paths entry", mkdirTool, { paths: ["d1", "d2"] }, {
    metadata: { created: true, paths: ["d1", "d2"] },
    exists: [{ path: "d1", value: true }, { path: "d2", value: true }],
  }),
  toolCase("rejects path combined with paths", mkdirTool, { path: "d1", paths: ["d2"] }, "invalid"),
  toolCase("rejects an empty mkdir request", mkdirTool, {}, "invalid"),
]);

defineToolCases("source aliases", setup, [
  toolCase("cp accepts source", cpTool, { source: "a.txt", destination: "b.txt" }, { file: { path: "b.txt", content: "hello\n" } }),
  toolCase("cp rejects an empty source list", cpTool, { destination: "b.txt" }, "invalid"),
  toolCase("mv accepts source", mvTool, { source: "c.txt", destination: "d.txt" }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "c.txt"), "move\n");
    },
    exists: [{ path: "c.txt", value: false }],
    file: { path: "d.txt", content: "move\n" },
  }),
  toolCase("mv rejects an empty source list", mvTool, { destination: "d.txt" }, "invalid"),
  toolCase("ln accepts source", lnTool, { source: "a.txt", destination: "link", symbolic: true }, { link: { path: "link", target: "a.txt" } }),
  toolCase("ln rejects an empty source list", lnTool, { destination: "link" }, "invalid"),
]);

defineToolCases("sed expression alias", setup, [
  toolCase("accepts expression without script", sedTool, { expression: "s/hello/bye/", path: "a.txt" }, { stdoutEquals: "bye\n" }),
  toolCase("rejects a request with no script or expression", sedTool, { paths: ["a.txt"] }, "invalid"),
]);

defineToolCases("grep limit alias", setup, [
  toolCase("limits matches with limit", grepTool, { pattern: ".+", path: "g.txt", limit: 1 }, { stdoutTrimEquals: "one" }),
  toolCase("stops filesWithMatches at limit", grepTool, { pattern: ".+", path: "g.txt", limit: 1, filesWithMatches: true }, { stdoutContains: "g.txt" }),
]);
