import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { catTool } from "../../src/tools/cat.js";
import { cutTool } from "../../src/tools/cut.js";
import { diffTool } from "../../src/tools/diff.js";
import { findTool } from "../../src/tools/find.js";
import { grepTool } from "../../src/tools/grep.js";
import { lnTool } from "../../src/tools/ln.js";
import { sortTool } from "../../src/tools/sort.js";
import { tailTool } from "../../src/tools/tail.js";
import { trTool } from "../../src/tools/tr.js";
import { uniqTool } from "../../src/tools/uniq.js";
import { type CaseContext, defineToolCases, toolCase } from "../cases.js";
import { makeSandbox } from "../helpers.js";

/** Seeds fixture files before one case runs. */
type Before = (context: CaseContext) => Promise<void>;

/**
 * Builds a `before` hook that writes fixture files under the case root.
 *
 * @param files - Relative file name to content.
 * @returns The hook that writes the files.
 */
function seed(files: Readonly<Record<string, string>>): Before {
  return async ({ root }: CaseContext) : Promise<void> => {
    const names: string[] = Object.keys(files);
    await Promise.all(names.map(async (name: string) : Promise<void> => {
      const target: string = path.join(root, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, files[name] as string);
    }));
  };
}

defineToolCases("remaining option branches", makeSandbox, [
  toolCase("covers cat delete marker and cut file paths", catTool, { showNonPrinting: true }, { stdin: "\u007f\n", stdoutContains: "^?" }),
  toolCase("cuts a field from a file", cutTool, { paths: ["cut"], fields: "2", delimiter: ":" }, { before: seed({ cut: "a:b:c" }), stdoutEquals: "b\n" }),
  toolCase("covers diff file-versus-directory and directory recursion", diffTool, { left: "dir", right: "file", recursive: true }, {
    before: async ({ root }) : Promise<void> => {
      await fs.mkdir(path.join(root, "dir"));
      await fs.writeFile(path.join(root, "file"), "x");
    },
    stdoutContains: "directory",
  }),
  toolCase("reports differing files while recursing", diffTool, { recursive: true, left: "dir", right: "dir2" }, { before: seed({ "dir/sub/a": "a", "dir2/sub/a": "b" }), exitCode: 1 }),
  toolCase("covers find with a file root", findTool, { paths: ["a"], type: "f" }, { before: seed({ a: "x" }), stdoutContains: "a" }),
  toolCase("covers grep missing stdin and no-match outcomes", grepTool, { pattern: "x" }, "invalid"),
  toolCase("exits nonzero without a match", grepTool, { pattern: "zzz" }, { stdin: "a\n", exitCode: 1 }),
  toolCase("covers ln verbose and sort/uniq/tail no-input errors", lnTool, { destination: "b", sources: ["a"], symbolic: true, verbose: true }, { before: seed({ a: "a" }), stdoutContains: "created" }),
  toolCase("rejects sort without input", sortTool, {}, "invalid"),
  toolCase("rejects uniq without input", uniqTool, {}, "invalid"),
  toolCase("rejects tail without input", tailTool, {}, "invalid"),
  toolCase("covers tr backslash escapes and invalid ranges", trTool, { set1: "\\\\", set2: "x" }, { stdin: "a\\b\n", stdoutContains: "axb" }),
  toolCase("translates escape sequences", trTool, { set1: "\\n\\t\\r", set2: "x" }, { stdin: "a\tb\n", stdoutEquals: "axb\n" }),
  toolCase("accepts a trailing range dash", trTool, { set1: "a-", set2: "x" }, { stdin: "a", check: (result) : void => { expect(result.result.exitCode).toBe(0); } }),
]);
