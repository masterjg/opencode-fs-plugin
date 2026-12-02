import { describe, expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { catTool } from "../../src/tools/cat.js";
import { cutTool } from "../../src/tools/cut.js";
import { grepTool } from "../../src/tools/grep.js";
import { headTool } from "../../src/tools/head.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { sedTool } from "../../src/tools/sed.js";
import { sortTool } from "../../src/tools/sort.js";
import { tailTool } from "../../src/tools/tail.js";
import { teeTool } from "../../src/tools/tee.js";
import { trTool } from "../../src/tools/tr.js";
import { uniqTool } from "../../src/tools/uniq.js";
import { wcTool } from "../../src/tools/wc.js";
import { type CaseContext, defineToolCases, toolCase } from "../cases.js";
import { makeSandbox, type RunSpecResult } from "../helpers.js";

/** Seeds fixture files before one case runs. */
type Before = (context: CaseContext) => Promise<void>;

/**
 * Builds a `before` hook that writes one fixture file.
 *
 * @param name - File name relative to the sandbox root.
 * @param content - File content.
 * @returns The hook that writes the file.
 */
function seedFile(name: string, content: string): Before {
  return async ({ root }: CaseContext) : Promise<void> => {
    await fs.writeFile(path.join(root, name), content);
  };
}

/**
 * Creates a sandbox preloaded with fixture files.
 *
 * @param contents - Fixture file names and their contents.
 * @returns The sandbox context.
 */
async function sandboxWith(contents: Readonly<Record<string, string>>): Promise<CaseContext> {
  const context: CaseContext = await makeSandbox();
  await Promise.all(Object.entries(contents).map(([name, content]) : Promise<void> => seedFile(name, content)(context)));
  return context;
}

/**
 * Splits wc output into its numeric columns.
 *
 * @param result - Tool result.
 * @returns The whitespace-separated columns.
 */
function wcColumns(result: RunSpecResult<never>): string[] {
  return result.result.stdout.toString().trim().split(/\s+/);
}

/**
 * Asserts that stdout contains no blank line.
 *
 * @param result - Tool result.
 */
function noBlankLine(result: RunSpecResult<never>): void {
  expect(result.result.stdout.toString()).not.toContain("\n\n");
}

describe("cat, head, tail, wc and tee", () : void => {
  defineToolCases("concatenates files and stdin with numbering", makeSandbox, [
    toolCase("prints a plain file", catTool, { paths: ["a"] }, { before: seedFile("a", "one\n\nthree\n"), stdoutEquals: "one\n\nthree\n" }),
    toolCase("numbers, squeezes blank lines and marks ends", catTool, { paths: ["a"], number: true, squeezeBlank: true, showEnds: true }, { before: seedFile("a", "one\n\nthree\n"), stdoutContains: "1  one$", check: noBlankLine }),
    toolCase("numbers non-blank stdin lines", catTool, { numberNonBlank: true }, { stdin: "a\n\nb", stdoutContains: "2  b" }),
    toolCase("squeezes blank stdin lines", catTool, { squeezeBlank: true }, { stdin: "a\n\n\nb\n", stdoutEquals: "a\n\nb\n" }),
  ]);

  defineToolCases("takes heads and tails by lines and bytes", makeSandbox, [
    toolCase("takes the first lines", headTool, { paths: ["a"], lines: 2 }, { before: seedFile("a", "1\n2\n3\n4\n5\n"), stdoutEquals: "1\n2\n" }),
    toolCase("takes the first bytes", headTool, { paths: ["a"], bytes: 3 }, { before: seedFile("a", "1\n2\n3\n4\n5\n"), stdoutEquals: "1\n2" }),
    toolCase("takes the last lines", tailTool, { paths: ["a"], lines: 2 }, { before: seedFile("a", "1\n2\n3\n4\n5\n"), stdoutEquals: "4\n5\n" }),
    toolCase("counts from the start", tailTool, { paths: ["a"], lines: 3, fromStart: true }, { before: seedFile("a", "1\n2\n3\n4\n5\n"), stdoutEquals: "3\n4\n5\n" }),
    toolCase("takes the last bytes", tailTool, { paths: ["a"], bytes: 2 }, { before: seedFile("a", "1\n2\n3\n4\n5\n"), stdoutEquals: "5\n" }),
    toolCase("marks several input files", headTool, { paths: ["a", "a"], lines: 1, verbose: true }, { before: seedFile("a", "1\n2\n3\n4\n5\n"), stdoutContains: "==> a <==" }),
    toolCase("tails stdin", tailTool, { lines: 2 }, { stdin: "1\n2\n3", stdoutEquals: "2\n3" }),
    toolCase("ignores fromStart when reading a raw stream", tailTool, { lines: 2, fromStart: true }, { stdin: "1\n2\n3", stdoutEquals: "2\n3" }),
  ]);

  defineToolCases("counts lines, words, bytes, chars and max line length", makeSandbox, [
    toolCase("reports the default counts", wcTool, { paths: ["a"] }, { before: seedFile("a", "one two\nthree\n"), stdoutContains: "2" }),
    toolCase("selects lines, chars and max line length", wcTool, { paths: ["a"], lines: true, chars: true, maxLineLength: true }, { before: seedFile("a", "one two\nthree\n"), stdoutContains: "a" }),
    toolCase("reports a total for repeated files", wcTool, { paths: ["a", "a"], lines: true }, { before: seedFile("a", "one two\nthree\n"), stdoutContains: "total" }),
    toolCase("counts words from stdin", wcTool, { words: true }, { stdin: "a b", stdoutTrimEquals: "2" }),
    toolCase("treats empty stdin as zero", wcTool, {}, { stdin: "", check: (result: RunSpecResult<never>) : void => { expect(wcColumns(result)).toEqual(["0", "0", "0"]); } }),
    toolCase("counts a blank stdin line", wcTool, {}, { stdin: "  \n", check: (result: RunSpecResult<never>) : void => { expect(wcColumns(result)).toEqual(["1", "0", "3"]); } }),
  ]);

  defineToolCases("tees stdin to files and stdout", makeSandbox, [
    toolCase("writes content to every file and stdout", teeTool, { paths: ["a", "b"], content: "hello" }, { stdoutEquals: "hello", file: { path: "a", content: "hello" } }),
    toolCase("appends content", teeTool, { paths: ["a"], append: true, content: "!" }, { before: seedFile("a", "hello"), file: { path: "a", content: "hello!" } }),
    toolCase("rejects an empty paths list", teeTool, { paths: [] }, "invalid"),
  ]);
});

describe("sort, uniq, cut and tr", () : void => {
  defineToolCases("sorts numerically, uniquely and by field", makeSandbox, [
    toolCase("sorts numerically and uniquely", sortTool, { numeric: true, unique: true }, { stdin: "10 b\n2 a\n2 a\n", stdoutEquals: "2 a\n10 b\n" }),
    toolCase("reverses the order", sortTool, { reverse: true }, { stdin: "a\nb\n", stdoutEquals: "b\na\n" }),
    toolCase("sorts by a case-insensitive field", sortTool, { field: 2, separator: " ", ignoreCase: true }, { stdin: "x B\ny a\n", stdoutEquals: "y a\nx B\n" }),
  ]);

  defineToolCases("filters adjacent duplicates and reports counts", makeSandbox, [
    toolCase("counts duplicate groups", uniqTool, { count: true }, { stdin: "a\na\nb\n", stdoutContains: "2 a" }),
    toolCase("keeps only repeated lines", uniqTool, { repeated: true }, { stdin: "a\na\nb\n", stdoutEquals: "a\n" }),
    toolCase("keeps unique lines ignoring case", uniqTool, { uniqueOnly: true, ignoreCase: true }, { stdin: "a\nA\nb\n", stdoutEquals: "b\n" }),
    toolCase("skips leading fields", uniqTool, { skipFields: 1, skipChars: 0 }, { stdin: "x a\ny a\n", stdoutEquals: "x a\n" }),
  ]);

  defineToolCases("cuts fields, characters and bytes", makeSandbox, [
    toolCase("cuts selected fields", cutTool, { fields: "1,3", delimiter: ":" }, { stdin: "a:b:c:d\n", stdoutEquals: "a:c\n" }),
    toolCase("complements a field", cutTool, { fields: "2", delimiter: ":", complement: true }, { stdin: "a:b:c\n", stdoutEquals: "a:c\n" }),
    toolCase("cuts character ranges", cutTool, { characters: "1-2" }, { stdin: "abcd\n", stdoutEquals: "ab\n" }),
    toolCase("cuts bytes", cutTool, { bytes: "2" }, { stdin: "abc\n", stdoutEquals: "b\n" }),
    toolCase("keeps lines without a delimiter", cutTool, { fields: "1", delimiter: ":", onlyDelimited: true }, { stdin: "plain\na:b\n", stdoutEquals: "plain\na\n" }),
    toolCase("rejects a request with no selector", cutTool, {}, { stdin: "x", error: "invalid" }),
  ]);

  defineToolCases("translates, deletes and squeezes characters", makeSandbox, [
    toolCase("translates a range", trTool, { set1: "a-z", set2: "A-Z" }, { stdin: "abc\n", stdoutEquals: "ABC\n" }),
    toolCase("deletes a range", trTool, { set1: "0-9", delete: true }, { stdin: "a1b2\n", stdoutEquals: "ab\n" }),
    toolCase("squeezes repeats", trTool, { set1: "a", squeeze: true }, { stdin: "aaab\n", stdoutEquals: "ab\n" }),
    toolCase("deletes the complement of a range", trTool, { set1: "a-z", complement: true, delete: true }, { stdin: "a1b!\n", stdoutEquals: "ab\n" }),
    toolCase("translates a character class", trTool, { set1: "[:digit:]", set2: "x" }, { stdin: "a1b2\n", stdoutEquals: "axbx\n" }),
    toolCase("rejects a dangling backslash", trTool, { set1: "\\" }, { stdin: "x", error: "invalid" }),
  ]);
});

describe("sed and grep", () : void => {
  defineToolCases("substitutes in streams and in place", makeSandbox, [
    toolCase("substitutes every match in a stream", sedTool, { script: "s/foo/bar/g" }, { stdin: "foo foo\n", stdoutEquals: "bar bar\n" }),
    toolCase("substitutes in place", sedTool, { script: "s/foo/bar/", paths: ["a"], inPlace: true }, { before: seedFile("a", "foo\n"), file: { path: "a", content: "bar\n" } }),
    toolCase("chains script and expressions", sedTool, { script: "s/a/b/", expressions: ["s/b/c/"] }, { stdin: "a\n", stdoutEquals: "c\n" }),
    toolCase("rejects an unsupported command", sedTool, { script: "d" }, { stdin: "x", error: "unsupported" }),
    toolCase("rejects in-place editing without paths", sedTool, { script: "s/a/b/", inPlace: true }, "invalid"),
    toolCase("accepts escaped delimiters", sedTool, { script: "s/a\\/b/c/" }, { stdin: "a/b\n", stdoutEquals: "c\n" }),
    toolCase("keeps a missing trailing newline", sedTool, { script: "s/foo/bar/" }, { stdin: "foo", stdoutEquals: "bar" }),
    toolCase("substitutes with extended regexp enabled", sedTool, { script: "s/foo/bar/", extendedRegexp: true }, { stdin: "foo\n", stdoutEquals: "bar\n" }),
    toolCase("rejects a malformed script", sedTool, { script: "s/ab" }, { stdin: "x", error: "invalid" }),
    toolCase("rejects a trailing backslash", sedTool, { script: "s/a\\" }, { stdin: "x", error: "invalid" }),
  ]);

  defineToolCases("greps files and stdin with common flags", () : Promise<CaseContext> => sandboxWith({ a: "one\nError two\nthree\n", b: "error\n" }), [
    toolCase("finds a literal match", grepTool, { pattern: "Error", paths: ["a"] }, { stdoutContains: "Error two" }),
    toolCase("ignores case with line numbers", grepTool, { pattern: "error", paths: ["a", "b"], ignoreCase: true, lineNumbers: true }, { stdoutContains: "a:2" }),
    toolCase("inverts the match", grepTool, { pattern: "Error", paths: ["a"], invert: true }, { stdoutContains: "one" }),
    toolCase("counts matches", grepTool, { pattern: "e", paths: ["a"], count: true, ignoreCase: true }, { stdoutContains: "3" }),
    toolCase("lists files with matches", grepTool, { pattern: "error", paths: ["a", "b"], filesWithMatches: true, ignoreCase: true }, { stdoutContains: "b" }),
    toolCase("lists files without matches", grepTool, { pattern: "zzz", paths: ["a", "b"], filesWithoutMatch: true }, { stdoutContains: "a" }),
    toolCase("prints only the match", grepTool, { pattern: "Error", paths: ["a"], onlyMatching: true }, { stdoutContains: "Error" }),
    toolCase("matches whole words", grepTool, { pattern: "one", paths: ["a"], word: true }, { stdoutContains: "one" }),
    toolCase("matches whole lines", grepTool, { pattern: "one", paths: ["a"], line: true }, { stdoutContains: "one" }),
    toolCase("matches a fixed string", grepTool, { pattern: "Error t", paths: ["a"], fixed: true }, { stdoutContains: "Error two" }),
    toolCase("includes context lines", grepTool, { pattern: "Error", paths: ["a"], context: 1 }, { stdoutContains: "one" }),
    toolCase("recurses through directories", grepTool, { pattern: "error", paths: ["."], recursive: true, ignoreCase: true }, { stdoutContains: "b" }),
    toolCase("greps stdin", grepTool, { pattern: "x" }, { stdin: "x\ny\n", stdoutEquals: "x\n" }),
    toolCase("rejects an invalid pattern", grepTool, { pattern: "[", paths: ["a"] }, "invalid"),
  ]);
});

describe("pipe", () : void => {
  defineToolCases("composes stages and writes output", () : Promise<CaseContext> => sandboxWith({ log: "b\na\nb\nERROR\n" }), [
    toolCase("chains stages and writes the output file", pipeTool, {
      stages: [
        { tool: "cat", args: { paths: ["log"] } },
        { tool: "grep", args: { pattern: "ERROR", invert: true } },
        { tool: "sort", args: { unique: true } },
      ],
      output: "out",
    }, {
      stdoutEquals: "a\nb\n",
      file: { path: "out", content: "a\nb\n" },
      metadata: { output: "out" },
    }),
  ]);

  defineToolCases("rejects unknown, non-pipeable and empty stages", makeSandbox, [
    toolCase("rejects an unknown tool", pipeTool, { stages: [{ tool: "nope" }] }, "unsupported"),
    toolCase("rejects a non-pipeable tool", pipeTool, { stages: [{ tool: "cp" }] }, "unsupported"),
    toolCase("rejects a stage without stdin", pipeTool, { stages: [{ tool: "grep", args: { pattern: "x" } }] }, "invalid"),
  ]);
});
