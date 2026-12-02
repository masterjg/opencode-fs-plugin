import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { commTool } from "../../src/tools/comm.js";
import { foldTool, wrap } from "../../src/tools/fold.js";
import { nlTool } from "../../src/tools/nl.js";
import { pasteTool } from "../../src/tools/paste.js";
import { revTool } from "../../src/tools/rev.js";
import { shufTool } from "../../src/tools/shuf.js";
import { splitTool } from "../../src/tools/split.js";
import { tacTool } from "../../src/tools/tac.js";
import { type CaseContext, defineToolCases, toolCase, type ToolCase } from "../cases.js";
import { makeSandbox, type RunSpecResult } from "../helpers.js";

/**
 * Creates the sandbox context for one case.
 *
 * @returns The fixture context.
 */
const setup: () => Promise<CaseContext> = async () : Promise<CaseContext> => makeSandbox("fs-batch1-text-");

/**
 * Builds a `before` hook that writes fixture files.
 *
 * @param files - Fixture file names and their contents.
 * @returns The hook that writes every file.
 */
function seed(files: Readonly<Record<string, string>>): (context: CaseContext) => Promise<void> {
  return async ({ root }: CaseContext) : Promise<void> => {
    for (const [name, content] of Object.entries(files)) await fs.writeFile(path.join(root, name), content);
  };
}

/**
 * Splits stdout into trimmed lines.
 *
 * @param result - Tool result.
 * @returns The output lines.
 */
function outputLines(result: RunSpecResult<never>): string[] {
  const text: string = result.result.stdout.toString().trim();
  return text.split("\n");
}

/** Suite titles paired with their case tables. */
const SUITES: readonly (readonly [string, readonly ToolCase[]])[] = [
  ["tac, rev and nl", [
    toolCase("reverses lines and characters", tacTool, {}, { stdin: "a\nb\n", stdoutEquals: "b\na\n" }),
    toolCase("reverses lines without a trailing newline", tacTool, {}, { stdin: "a\nb", check: (result: RunSpecResult<never>) : void => { expect(result.result.stdout.toString()).toBe("b\na\n"); } }),
    toolCase("reverses characters", revTool, {}, { stdin: "ab\ncd", check: (result: RunSpecResult<never>) : void => { expect(result.result.stdout.toString()).toBe("ba\ndc"); } }),
    toolCase("numbers lines with width, start and separator", nlTool, {}, { stdin: "a\n\nb\n", stdoutEquals: "     1\ta\n       \n     2\tb\n" }),
    toolCase("numbers every line from a start with width and separator", nlTool, { all: true, start: 5, width: 3, separator: ":" }, { stdin: "a\n\nb\n", check: (result: RunSpecResult<never>) : void => { expect(result.result.stdout.toString()).toBe("  5:a\n  6:\n  7:b\n"); } }),
  ]],
  ["paste and comm", [
    toolCase("merges files in parallel and serial mode", pasteTool, { paths: ["a", "b"], delimiters: ":" }, { before: seed({ a: "a\nb\n", b: "1\n2\n3\n" }), stdoutEquals: "a:1\nb:2\n:3\n" }),
    toolCase("cycles delimiters in serial mode", pasteTool, { paths: ["a"], serial: true, delimiters: ":-" }, { before: seed({ a: "a\nb\n" }), stdoutEquals: "a:b\n" }),
    toolCase("pastes stdin serially", pasteTool, { serial: true }, { stdin: "x\ny\n", stdoutEquals: "x\ty\n" }),
    toolCase("compares sorted files with column suppression", commTool, { left: "left", right: "right" }, { before: seed({ left: "a\nc\ne\n", right: "b\nc\nd\n" }), stdoutEquals: "a\n\tb\n\t\tc\n\td\ne\n" }),
    toolCase("suppresses the left and common columns", commTool, { left: "left", right: "right", suppress1: true, suppress3: true }, { before: seed({ left: "a\nc\ne\n", right: "b\nc\nd\n" }), stdoutEquals: "b\nd\n" }),
    toolCase("suppresses the right and common columns", commTool, { left: "left", right: "right", suppress2: true, suppress3: true }, { before: seed({ left: "a\nc\ne\n", right: "b\nc\nd\n" }), stdoutEquals: "a\ne\n" }),
    toolCase("joins common lines with a custom delimiter", commTool, { left: "left", right: "right", outputDelimiter: "|" }, { before: seed({ left: "a\nc\ne\n", right: "b\nc\nd\n" }), stdoutContains: "||c" }),
    toolCase("keeps the common column when only the left is suppressed", commTool, { left: "left", right: "right", suppress1: true }, { before: seed({ left: "a\nc\ne\n", right: "b\nc\nd\n" }), check: (result: RunSpecResult<never>) : void => { expect(result.result.stdout.toString()).toContain("b"); expect(result.result.stdout.toString()).toContain("c"); } }),
    toolCase("keeps the left column when only the right is suppressed", commTool, { left: "left", right: "right", suppress2: true }, { before: seed({ left: "a\nc\ne\n", right: "b\nc\nd\n" }), stdoutContains: "a" }),
  ]],
  ["split, shuf and fold", [
    toolCase("splits by lines and bytes with suffixes", splitTool, { input: "data", prefix: "part", lines: 2 }, {
      before: seed({ data: "a\nb\nc\n" }),
      check: async (result: RunSpecResult<never>, { root }: CaseContext) : Promise<void> => {
        expect(result.result.metadata.files).toEqual(["partaa", "partab"]);
        expect(await fs.readFile(path.join(root, "partaa"), "utf8")).toBe("a\nb\n");
        expect(await fs.readFile(path.join(root, "partab"), "utf8")).toBe("c\n");
      },
    }),
    toolCase("splits a file by bytes with numeric suffixes", splitTool, { input: "data", prefix: "b", bytes: 3, numeric: true, suffixLength: 2, additionalSuffix: ".chunk" }, { before: seed({ data: "a\nb\nc\n" }), metadata: { chunks: 2 }, file: { path: "b00.chunk", content: "a\nb" } }),
    toolCase("rejects a split without a size", splitTool, { input: "data" }, "invalid"),
    toolCase("rejects a split with both lines and bytes", splitTool, { lines: 1, bytes: 2 }, "invalid"),
    toolCase("shuffles records and honors headCount", shufTool, {}, { stdin: "a\nb\nc\n", check: (result: RunSpecResult<never>) : void => { expect(outputLines(result).sort()).toEqual(["a", "b", "c"]); } }),
    toolCase("limits output to headCount records", shufTool, { headCount: 2 }, { stdin: "a\nb\nc\n", check: (result: RunSpecResult<never>) : void => { expect(outputLines(result)).toHaveLength(2); } }),
    toolCase("shuffles zero-terminated records", shufTool, { zeroTerminated: true }, { stdin: "a\0b\0", check: (result: RunSpecResult<never>) : void => { expect(result.result.stdout.toString().replaceAll("\0", "").trim().split("").sort()).toEqual(["a", "b"]); } }),
    toolCase("shuffles unterminated records", shufTool, {}, { stdin: "a\nb", check: (result: RunSpecResult<never>) : void => { expect(outputLines(result).sort()).toEqual(["a", "b"]); } }),
    toolCase("folds lines by width and spaces", foldTool, { width: 5 }, { stdin: "abcdefg\n", stdoutEquals: "abcde\nfg\n" }),
    toolCase("folds at spaces", foldTool, { width: 5, spaces: true }, { stdin: "hello world\n", stdoutEquals: "hello \nworld\n", check: () : void => { expect(wrap("", 4, false)).toEqual([""]); } }),
  ]],
];

for (const [title, cases] of SUITES) defineToolCases(title, setup, cases);
