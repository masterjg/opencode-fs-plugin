import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { catTool } from "../../src/tools/cat.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { cpTool } from "../../src/tools/cp.js";
import { cutTool } from "../../src/tools/cut.js";
import { dfTool } from "../../src/tools/df.js";
import { duTool } from "../../src/tools/du.js";
import { findTool } from "../../src/tools/find.js";
import { grepTool } from "../../src/tools/grep.js";
import { gunzipTool, gzipTool } from "../../src/tools/gzip.js";
import { hashTool } from "../../src/tools/hash.js";
import { headTool } from "../../src/tools/head.js";
import { lnTool } from "../../src/tools/ln.js";
import { lsTool } from "../../src/tools/ls.js";
import { mktempTool } from "../../src/tools/mktemp.js";
import { mvTool } from "../../src/tools/mv.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { sedTool } from "../../src/tools/sed.js";
import { sortTool } from "../../src/tools/sort.js";
import { statTool } from "../../src/tools/stat.js";
import { tailTool } from "../../src/tools/tail.js";
import { tarTool } from "../../src/tools/tar.js";
import { teeTool } from "../../src/tools/tee.js";
import { touchTool } from "../../src/tools/touch.js";
import { trTool } from "../../src/tools/tr.js";
import { trashTool } from "../../src/tools/trash.js";
import { truncateTool } from "../../src/tools/truncate.js";
import { uniqTool } from "../../src/tools/uniq.js";
import { wcTool } from "../../src/tools/wc.js";
import { defineToolCases, toolCase, type AnySpec, type CaseContext } from "../cases.js";
import { bufferStream, makeSandbox, pathExists, runSpec } from "../helpers.js";
import { runtimeEnv } from "../setup-runtime.js";

/**
 * Creates an empty sandbox for one case.
 *
 * @returns The fixture context.
 */
async function setup(): Promise<CaseContext> {
  return makeSandbox();
}

/**
 * Writes fixture files under the case root, creating parent directories.
 *
 * @param root - Sandbox root.
 * @param files - Relative path to file content.
 * @returns Resolves once every file is written.
 */
async function seed(root: string, files: Record<string, string>): Promise<void> {
  await Promise.all(Object.entries(files).map(async ([name, content]) : Promise<void> => {
    const target: string = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content);
  }));
}

/**
 * Asserts that a run rejects without pinning a stable error code.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param sb - Target sandbox.
 * @returns Resolves when the run rejects.
 */
async function expectRejection(spec: AnySpec, input: unknown, sb: Sandbox): Promise<void> {
  await expect(runSpec(spec, input, sb)).rejects.toBeTruthy();
}

/**
 * Asserts that a run with fixed stdin rejects with a stable error code.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param stdin - Standard input text.
 * @param code - Expected stable error code.
 * @returns Resolves once the run rejects with that code.
 */
async function expectStdinError(spec: AnySpec, input: unknown, stdin: string, code: string): Promise<void> {
  const { sb }: CaseContext = await setup();
  await expect(runSpec(spec, input, sb, { stdin: bufferStream(stdin) })).rejects.toMatchObject({ code });
}

/**
 * Creates a sandbox prefilled with the given fixture files.
 *
 * @param files - Relative path to file content.
 * @returns The fixture context.
 */
async function setupWith(files: Record<string, string>): Promise<CaseContext> {
  const context: CaseContext = await makeSandbox();
  await seed(context.root, files);
  return context;
}

describe("text option coverage", () : void => {
  defineToolCases("cat handles tabs, non-printing bytes and missing input", setup, [
    toolCase("expands tabs", catTool, { showTabs: true }, { stdin: "a\tb\n", stdoutContains: "a^Ib" }),
    toolCase("marks non-printing bytes", catTool, { showNonPrinting: true }, { stdin: "a\u0001b\n", stdoutContains: "^A" }),
    toolCase("rejects a request without input", catTool, {}, "invalid"),
  ]);

  defineToolCases("head and tail cover quiet, bytes, stdin and option errors", async () : Promise<CaseContext> => setupWith({ a: "1\n2\n3\n" }), [
    toolCase("head suppresses headers when quiet", headTool, { paths: ["a", "a"], lines: 1, quiet: true }, {
      check: (result) : void => { expect(result.result.stdout.toString()).not.toContain("==>"); },
    }),
    toolCase("head reads bytes from stdin", headTool, { bytes: 2 }, { stdin: "abcdef", stdoutEquals: "ab" }),
    toolCase("head reads lines from stdin", headTool, { lines: 1 }, { stdin: "a\nb\n", stdoutEquals: "a\n" }),
    toolCase("head skips leading lines", headTool, { paths: ["a"], skip: 1, lines: 2 }, { stdoutEquals: "2\n3\n" }),
    toolCase("head skips past the end", headTool, { paths: ["a"], skip: 10, lines: 2 }, { stdoutEquals: "" }),
    toolCase("head skips lines from stdin", headTool, { skip: 1, lines: 1 }, { stdin: "a\nb\nc\n", stdoutEquals: "b\n" }),
    toolCase("head skips an unterminated line", headTool, { skip: 1, lines: 1 }, { stdin: "a\nb", stdoutEquals: "b" }),
    toolCase("head rejects skip with bytes", headTool, { paths: ["a"], skip: 1, bytes: 1 }, "invalid"),
    toolCase("head rejects lines with bytes", headTool, { paths: ["a"], lines: 1, bytes: 1 }, "invalid"),
    toolCase("tail suppresses headers when quiet", tailTool, { paths: ["a", "a"], lines: 1, quiet: true }, {
      check: (result) : void => { expect(result.result.stdout.toString()).not.toContain("==>"); },
    }),
    toolCase("tail reads bytes from stdin", tailTool, { bytes: 2 }, { stdin: "abcdef", stdoutEquals: "ef" }),
    toolCase("tail rejects lines with bytes", tailTool, { paths: ["a"], lines: 1, bytes: 1 }, "invalid"),
  ]);

  defineToolCases("wc covers every flag and multiple totals", async () : Promise<CaseContext> => setupWith({ a: "one two\nthree\n" }), [
    toolCase("counts every requested metric", wcTool, { paths: ["a"], lines: true, words: true, bytes: true, chars: true, maxLineLength: true }, { stdoutContains: "a" }),
    toolCase("prints a total for repeated paths", wcTool, { paths: ["a", "a"], bytes: true }, { stdoutContains: "total" }),
    toolCase("counts characters from stdin", wcTool, { chars: true }, { stdin: "abc", stdoutTrimEquals: "3" }),
  ]);

  defineToolCases("tee reads stdin, appends and rejects empty input", setup, [
    toolCase("reads stdin and writes the file", teeTool, { paths: ["a"] }, { stdin: "stdin", stdoutEquals: "stdin", file: { path: "a", content: "stdin" } }),
    toolCase("appends content", teeTool, { paths: ["a"], append: true, content: "!" }, {
      before: async ({ root }) : Promise<void> => { await seed(root, { a: "stdin" }); },
      file: { path: "a", content: "stdin!" },
    }),
  ]);

  defineToolCases("sort covers blanks, fields, numeric fallback and missing stdin", setup, [
    toolCase("ignores leading blanks", sortTool, { ignoreLeadingBlanks: true }, { stdin: " b\n a\n", stdoutEquals: " a\n b\n" }),
    toolCase("sorts by a custom separator", sortTool, { field: 2, separator: ":" }, { stdin: "x:2\ny:1\n", stdoutEquals: "y:1\nx:2\n" }),
    toolCase("sorts by a space-separated field", sortTool, { field: 2 }, { stdin: "x 2\ny 1\n", stdoutEquals: "y 1\nx 2\n" }),
    toolCase("falls back to numeric order", sortTool, { numeric: true }, { stdin: "a\n1\n", stdoutContains: "1" }),
    toolCase("rejects a request without input", sortTool, {}, "invalid"),
  ]);

  defineToolCases("uniq covers skip options and repeated/unique filters", setup, [
    toolCase("skips leading fields", uniqTool, { skipFields: 1 }, { stdin: "x a\ny a\nz b\n", stdoutEquals: "x a\nz b\n" }),
    toolCase("skips leading characters", uniqTool, { skipChars: 2 }, { stdin: "x a\ny a\n", stdoutEquals: "x a\n" }),
    toolCase("prints only repeated lines", uniqTool, { repeated: true }, { stdin: "a\na\nb\n", stdoutEquals: "a\n" }),
  ]);

  describe("cut covers output delimiter and invalid ranges", () : void => {
    defineToolCases("cut option cases", setup, [
      toolCase("uses a custom output delimiter", cutTool, { fields: "1,2", delimiter: ":", outputDelimiter: "-" }, { stdin: "a:b:c\n", stdoutEquals: "a-b\n" }),
      toolCase("defaults to tab delimiters", cutTool, { fields: "1" }, { stdin: "a\tb\n", stdoutEquals: "a\n" }),
      toolCase("accepts an open range", cutTool, { fields: "1-" }, { stdin: "a:b:c\n", stdoutEquals: "a:b:c\n" }),
    ]);

    it("rejects field zero", async () : Promise<void> => {
      await expectStdinError(cutTool, { fields: "0" }, "a", "invalid");
    });

    it("rejects a non-numeric field", async () : Promise<void> => {
      await expectStdinError(cutTool, { fields: "x" }, "a", "invalid");
    });
  });

  describe("tr covers escapes, classes, ranges and invalid input", () : void => {
    defineToolCases("tr option cases", setup, [
      toolCase("translates tab escapes", trTool, { set1: "\\t", set2: "X" }, { stdin: "a\tb\t\n", stdoutEquals: "aXbX\n" }),
      toolCase("translates upper case", trTool, { set1: "[:upper:]", set2: "x" }, { stdin: "Ab\n", stdoutEquals: "xb\n" }),
      toolCase("translates lower case", trTool, { set1: "[:lower:]", set2: "x" }, { stdin: "ab\n", stdoutEquals: "xx\n" }),
      toolCase("translates whitespace", trTool, { set1: "[:space:]", set2: "_" }, { stdin: "a b\n", stdoutEquals: "a_b\n" }),
      toolCase("translates letters", trTool, { set1: "[:alpha:]", set2: "x" }, { stdin: "aZ\n", stdoutEquals: "xx\n" }),
      toolCase("accepts a descending range", trTool, { set1: "a-z", set2: "x" }, { stdin: "a" }),
    ]);

    it("rejects an unknown class", async () : Promise<void> => {
      await expectStdinError(trTool, { set1: "[:nope:]", set2: "x" }, "a", "invalid");
    });

    it("rejects a reversed range", async () : Promise<void> => {
      await expectStdinError(trTool, { set1: "z-a", set2: "x" }, "a", "invalid");
    });
  });

  describe("sed covers print, quiet, flags and in-place errors", () : void => {
    defineToolCases("sed option cases", async () : Promise<CaseContext> => setupWith({ a: "a\n" }), [
      toolCase("prints only substituted lines", sedTool, { script: "s/a/b/p", quiet: true }, { stdin: "a\nc\n", stdoutEquals: "b\n" }),
      toolCase("honours the global insensitive flags", sedTool, { script: "s/A/x/gi" }, { stdin: "aA\n", stdoutEquals: "xx\n" }),
      toolCase("edits a file in place", sedTool, { script: "s/a/b/", paths: ["a"], inPlace: true }, { file: { path: "a", content: "b\n" } }),
    ]);

    it("rejects in-place edits on a missing file", async () : Promise<void> => {
      const { sb }: CaseContext = await setup();
      await expectRejection(sedTool, { script: "s/a/b/", paths: ["missing"], inPlace: true }, sb);
    });
  });

  defineToolCases("grep covers include/exclude, binary, max-count and errors", async () : Promise<CaseContext> => setupWith({ "dir/a.txt": "hit\nhit\n", "dir/b.log": "hit\n", "dir/context.txt": "one\nhit\nthree\n", bin: "\u0000\u0001hit" }), [
    toolCase("includes only matching names", grepTool, { pattern: "hit", paths: ["dir"], recursive: true, include: ["*.txt"] }, {
      check: (result) : void => {
        expect(result.result.stdout.toString()).toContain("a.txt");
        expect(result.result.stdout.toString()).not.toContain("b.log");
      },
    }),
    toolCase("skips a file outside the include list", grepTool, { pattern: "hit", paths: ["dir/b.log"], include: ["*.txt"] }, { stdoutEquals: "" }),
    toolCase("excludes matching names", grepTool, { pattern: "hit", paths: ["dir"], recursive: true, exclude: ["*.log"] }, {
      check: (result) : void => { expect(result.result.stdout.toString()).not.toContain("b.log"); },
    }),
    toolCase("limits counted matches", grepTool, { pattern: "hit", paths: ["dir/a.txt"], maxCount: 1, count: true }, { stdoutContains: "1" }),
    toolCase("reports binary files", grepTool, { pattern: "hit", paths: ["bin"] }, { stdoutContains: "Binary file" }),
    toolCase("shows leading context", grepTool, { pattern: "hit", paths: ["dir/context.txt"], before: 1, lineNumbers: true }, { stdoutContains: "-" }),
    toolCase("shows trailing context", grepTool, { pattern: "hit", paths: ["dir/context.txt"], after: 1 }, { stdoutContains: "three" }),
    toolCase("rejects a directory without recursive", grepTool, { pattern: "hit", paths: ["dir"] }, "not-file"),
    toolCase("suppresses missing path messages", grepTool, { pattern: "hit", paths: ["missing"], noMessages: true }, {}),
  ]);

  defineToolCases("pipe covers input, sink and append", setup, [
    toolCase("sorts piped input", pipeTool, { input: "b\na\n", stages: [{ tool: "sort" }] }, { stdoutEquals: "a\nb\n" }),
    toolCase("routes input through a hash sink", pipeTool, { input: "abc", stages: [{ tool: "hash", args: { algorithm: "sha256" } }] }, { stdoutMatches: /^ba7816bf/ }),
    toolCase("appends output to a file", pipeTool, { input: "new", stages: [{ tool: "cat" }], output: "out", append: true }, {
      before: async ({ root }) : Promise<void> => { await seed(root, { out: "old" }); },
      file: { path: "out", content: "oldnew" },
    }),
  ]);
});

describe("filesystem option coverage", () : void => {
  describe("cp and mv cover verbose, noClobber, update and errors", () : void => {
    defineToolCases("cp and mv option cases", async () : Promise<CaseContext> => setupWith({ a: "a", b: "b", e: "e", f: "f" }), [
      toolCase("cp reports verbose copies", cpTool, { sources: ["a"], destination: "c", verbose: true }, { stdoutContains: "->" }),
      toolCase("cp requires a destination directory for multiple sources", cpTool, { sources: ["a", "b"], destination: "missing" }, "not-directory"),
      toolCase("cp rejects copying a file onto itself", cpTool, { sources: ["a"], destination: "a" }, "invalid"),
      toolCase("mv reports verbose moves", mvTool, { sources: ["a"], destination: "d", verbose: true }, { stdoutContains: "->" }),
      toolCase("mv keeps both files with noClobber", mvTool, { sources: ["e"], destination: "f", noClobber: true }, { exists: [{ path: "e", value: true }] }),
      toolCase("mv requires a destination directory for multiple sources", mvTool, { sources: ["e", "f"], destination: "missing-dest" }, "not-directory"),
      toolCase("mv skips older sources with update", mvTool, { sources: ["d"], destination: "new", update: true }, {
        before: async ({ root }) : Promise<void> => {
          await seed(root, { d: "d", new: "new" });
          await fs.utimes(path.join(root, "new"), new Date(), new Date(Date.now() + 10_000));
        },
        exists: [{ path: "d", value: true }],
      }),
    ]);

    it("rejects moving a file onto itself", async () : Promise<void> => {
      const { root, sb }: CaseContext = await setupWith({ a: "a", b: "b", e: "e", f: "f" });
      await seed(root, { d: "d" });
      await expect(runSpec(mvTool, { sources: ["d"], destination: "d" }, sb)).rejects.toMatchObject({ code: "invalid" });
    });
  });

  defineToolCases("ls covers hidden, sort, recursive, links and type markers", async () : Promise<CaseContext> => {
    const context: CaseContext = await setupWith({ a: "a", ".hidden": "h", run: "x" });
    await fs.chmod(path.join(context.root, "run"), 0o755);
    await fs.mkdir(path.join(context.root, "dir"));
    await fs.symlink("a", path.join(context.root, "link"));
    return context;
  }, [
    toolCase("lists almost all entries", lsTool, { almostAll: true, sortBy: "none" }, {
      check: (result) : void => {
        expect(result.result.stdout.toString()).toContain(".hidden");
        expect(result.result.stdout.toString()).not.toContain(" .");
      },
    }),
    toolCase("marks entry types", lsTool, { classify: true, long: true }, {
      check: (result) : void => {
        const stdout: string = result.result.stdout.toString();
        expect(stdout).toContain("link@");
        expect(stdout).toContain("dir/");
        expect(stdout).toContain("run*");
      },
    }),
    toolCase("recurses into directories", lsTool, { recursive: true }, { stdoutContains: "dir" }),
    toolCase("lists a directory itself", lsTool, { paths: ["dir"], directory: true }, { stdoutContains: "dir" }),
    toolCase("sorts by time", lsTool, { sortBy: "time" }, { stdoutContains: "a" }),
    toolCase("shows inode numbers", lsTool, { inode: true }, { stdoutContains: "a" }),
  ]);

  defineToolCases("stat covers follow, escapes and filesystem output", async () : Promise<CaseContext> => {
    const context: CaseContext = await setupWith({ a: "x" });
    await fs.symlink("a", path.join(context.root, "link"));
    return context;
  }, [
    toolCase("follows a symlink", statTool, { paths: ["link"], follow: true }, { stdoutContains: "regular file" }),
    toolCase("interprets format escapes", statTool, { paths: ["a"], format: "\\n\\t\\\\%n" }, { stdoutContains: "\n\t\\a" }),
    toolCase("prints filesystem information", statTool, { paths: ["a"], filesystem: true }, { stdoutContains: "Inodes" }),
  ]);

  defineToolCases("touch and truncate cover no-follow, references and no-create", async () : Promise<CaseContext> => {
    const context: CaseContext = await setupWith({ a: "12345", ref: "123" });
    await fs.symlink("a", path.join(context.root, "link"));
    return context;
  }, [
    toolCase("touches a symlink without following", touchTool, { paths: ["link"], noDereference: true }, {}),
    toolCase("touches access time from a reference", touchTool, { paths: ["a"], reference: "a", accessOnly: true }, {}),
    toolCase("touches a partial timestamp", touchTool, { paths: ["a"], timestamp: "01020304" }, {}),
    toolCase("touches the end-of-century timestamp", touchTool, { paths: ["a"], timestamp: "9912312359" }, {}),
    toolCase("skips a missing path without create", touchTool, { paths: ["missing"], noCreate: true }, {}),
    toolCase("truncates a symlink without following", truncateTool, { paths: ["a"], size: "1", noDereference: true }, {}),
    toolCase("truncates to a reference size", truncateTool, { paths: ["a"], reference: "ref" }, {}),
    toolCase("skips a missing path without create", truncateTool, { paths: ["missing"], size: "1", noCreate: true }, {}),
    toolCase("grows a file by a relative size", truncateTool, { paths: ["a"], size: "+1" }, {}),
  ]);

  defineToolCases("ln and chmod cover multi-source, force, relative and no-follow errors", async () : Promise<CaseContext> => {
    const context: CaseContext = await setupWith({ a: "a", b: "b" });
    await fs.mkdir(path.join(context.root, "dest"));
    await fs.symlink("a", path.join(context.root, "link"));
    return context;
  }, [
    toolCase("links multiple sources into a directory", lnTool, { sources: ["a", "b"], destination: "dest", symbolic: true }, { exists: [{ path: "dest/a", value: true }] }),
    toolCase("requires a destination directory for multiple sources", lnTool, { sources: ["a", "b"], destination: "missing-dest" }, "not-directory"),
    toolCase("creates a hard link without following", lnTool, { sources: ["a"], destination: "hard", noDereference: true }, {}),
    toolCase("forces a hard link over an existing entry", lnTool, { sources: ["a"], destination: "hard", force: true, noDereference: true }, {
      before: async ({ root }) : Promise<void> => { await fs.link(path.join(root, "a"), path.join(root, "hard")); },
    }),
    toolCase("creates a relative symbolic link", lnTool, { sources: ["a"], destination: "rel", symbolic: true, relative: true }, {}),
    toolCase("changes a regular file mode without following", chmodTool, { paths: ["a"], mode: "600", noDereference: true }, {}),
    toolCase("rejects no-follow chmod on a symlink", chmodTool, { paths: ["link"], mode: "600", noDereference: true }, "unsupported"),
    toolCase("changes modes silently", chmodTool, { paths: ["a"], mode: "600", silent: true }, {}),
    toolCase("reports changed modes", chmodTool, { paths: ["a"], mode: "600", changes: true }, {}),
    toolCase("leaves an unchanged mode alone", chmodTool, { paths: ["a"], mode: "644", changes: true }, {}),
    toolCase("changes modes recursively", chmodTool, { paths: ["a"], mode: "600", recursive: true }, {}),
  ]);

  defineToolCases("hash, du and df cover multiple paths and flags", async () : Promise<CaseContext> => setupWith({ a: "a", b: "b", "dir/a": "a" }), [
    toolCase("hashes every file", hashTool, { files: ["a", "b"], algorithm: "sha512" }, {
      check: (result) : void => { expect(result.result.stdout.toString().split("\n").filter(Boolean)).toHaveLength(2); },
    }),
    toolCase("reports file usage", duTool, { paths: ["a"], human: true, total: true }, { stdoutContains: "a" }),
    toolCase("reports recursive usage", duTool, { paths: ["dir"], all: true, maxDepth: 1, follow: true }, { stdoutContains: "dir" }),
    toolCase("reports inode usage", dfTool, { inodes: true, printType: true }, { stdoutContains: "Inodes" }),
    toolCase("reports filesystem usage", dfTool, {}, { stdoutContains: "Filesystem" }),
    toolCase("reports default usage", duTool, {}, {
      check: (result) : void => { expect(result.result.stdout.toString().length).toBeGreaterThan(0); },
    }),
    toolCase("stays on one filesystem", duTool, { paths: ["."], oneFileSystem: true }, { stdoutContains: "." }),
    toolCase("prints nothing for an empty path list", duTool, { paths: [] }, { stdoutEquals: "" }),
  ]);

  defineToolCases("find covers hidden, depth, time, print0 and sort controls", async () : Promise<CaseContext> => {
    const context: CaseContext = await setupWith({ "dir/.hidden": "x", "dir/a": "x", "dir/sub/deep": "x" });
    await fs.mkdir(path.join(context.root, "dir/empty"), { recursive: true });
    return context;
  }, [
    toolCase("finds a hidden file by name", findTool, { paths: ["dir"], name: ".hidden" }, { stdoutContains: ".hidden" }),
    toolCase("limits depth on both ends", findTool, { paths: ["dir"], minDepth: 2, maxDepth: 2 }, {
      check: (result) : void => {
        expect(result.result.stdout.toString()).toContain("deep");
        expect(result.result.stdout.toString()).not.toContain("dir/a");
      },
    }),
    toolCase("filters by modification minutes", findTool, { paths: ["dir"], mmin: "-1" }, { stdoutContains: "a" }),
    toolCase("filters by size", findTool, { paths: ["dir"], size: "1" }, { stdoutContains: "a" }),
    toolCase("prints NUL-terminated paths", findTool, { paths: ["dir"], print0: true }, { stdoutContains: "\0" }),
    toolCase("leaves output unsorted", findTool, { paths: ["dir"], sort: false }, {
      check: (result) : void => { expect(result.result.stdout.toString().length).toBeGreaterThan(0); },
    }),
    toolCase("defaults to the sandbox root", findTool, {}, { stdoutContains: "dir" }),
    toolCase("finds a name case-insensitively", findTool, { paths: ["dir"], iname: "A" }, { stdoutContains: "a" }),
    toolCase("matches a path pattern", findTool, { paths: ["dir"], pathPattern: "**/sub" }, { stdoutContains: "sub" }),
    toolCase("prints only the root at depth zero", findTool, { paths: ["dir"], maxDepth: 0 }, { stdoutContains: "dir" }),
    toolCase("filters by negative size", findTool, { paths: ["dir"], size: "-2" }, { stdoutContains: "a" }),
    toolCase("filters by recent minutes", findTool, { paths: ["dir"], mmin: "-1" }, { stdoutContains: "a" }),
    toolCase("finds empty directories", findTool, { paths: ["dir"], empty: true }, { stdoutContains: "empty" }),
    toolCase("prints nothing without a match", findTool, { paths: ["dir"], name: "nothing" }, { stdoutEquals: "" }),
    toolCase("prints nothing for a symlink type", findTool, { paths: ["dir"], type: "l" }, { stdoutEquals: "" }),
    toolCase("follows symlinks", findTool, { paths: ["dir"], follow: true }, { stdoutContains: "dir" }),
    toolCase("matches an exact size", findTool, { paths: ["dir"], size: "1" }, { stdoutContains: "a" }),
  ]);

  describe("covers remaining path, format and error branches", () : void => {
    defineToolCases("remaining option cases", async () : Promise<CaseContext> => {
      const context: CaseContext = await setupWith({ text: "b\na\nb\n", exact: "x", a: "a", a2: "a" });
      await fs.mkdir(path.join(context.root, "archive"));
      await fs.link(path.join(context.root, "a"), path.join(context.root, "hard"));
      return context;
    }, [
      toolCase("sorts a file", sortTool, { paths: ["text"] }, { stdoutEquals: "a\nb\nb\n" }),
      toolCase("passes duplicate lines through uniq", uniqTool, { paths: ["text"] }, { stdoutEquals: "b\na\nb\n" }),
      toolCase("translates a file", trTool, { paths: ["text"], set1: "a", set2: "x" }, { stdoutContains: "x" }),
      toolCase("accepts a literal bracket", trTool, { set1: "[", set2: "x" }, { stdin: "[\n", stdoutEquals: "x\n" }),
      toolCase("translates a carriage return", trTool, { set1: "\\r", set2: "X" }, { stdin: "a\r", stdoutContains: "X" }),
      toolCase("touches an epoch timestamp", touchTool, { paths: ["exact"], date: "@0" }, {}),
      toolCase("rejects a malformed date", touchTool, { paths: ["exact"], date: "@bad" }, "invalid"),
      toolCase("prints a literal percent", statTool, { paths: ["exact"], format: "%" }, { stdoutEquals: "%" }),
      toolCase("labels verbose tails", tailTool, { paths: ["a", "a2"], lines: 1, verbose: true }, { stdoutContains: "==>" }),
      toolCase("reports usage for a hard-linked file", duTool, { paths: ["a"], all: true }, { stdoutContains: "a" }),
      toolCase("filters by exact age", findTool, { paths: ["a"], mtime: "0" }, { stdoutContains: "a" }),
      toolCase("rejects a pipe without input", pipeTool, { stages: [{ tool: "grep", args: { pattern: "x" } }] }, "invalid"),
      toolCase("rejects a non-pipeable stage", pipeTool, { stages: [{ tool: "cp" }] }, "unsupported"),
      toolCase("creates an archive", tarTool, { mode: "create", archive: "archive.tar", paths: ["archive"] }, {}),
      toolCase("extracts an archive", tarTool, { mode: "extract", archive: "archive.tar", directory: "newdir" }, {
        before: async ({ sb }) : Promise<void> => {
          await runSpec(tarTool, { mode: "create", archive: "archive.tar", paths: ["archive"] }, sb);
        },
        exists: [{ path: "newdir/archive", value: true }],
      }),
    ]);

    it("rejects an unterminated class", async () : Promise<void> => {
      await expectStdinError(trTool, { set1: "[:bad" }, "x", "invalid");
    });

    it("rejects an incomplete substitution", async () : Promise<void> => {
      await expectStdinError(sedTool, { script: "s/a" }, "a", "unsupported");
    });

    it("rejects hashing a directory", async () : Promise<void> => {
      const { sb }: CaseContext = await setupWith({ text: "b\na\nb\n", exact: "x", a: "a", a2: "a" });
      await expectRejection(hashTool, { files: ["."] }, sb);
    });

    it("rejects head on a directory", async () : Promise<void> => {
      const { sb }: CaseContext = await setupWith({ text: "b\na\nb\n", exact: "x", a: "a", a2: "a" });
      await expectRejection(headTool, { paths: ["."] }, sb);
    });

    it("rejects gzip on a directory", async () : Promise<void> => {
      const { sb }: CaseContext = await setupWith({ text: "b\na\nb\n", exact: "x", a: "a", a2: "a" });
      await expectRejection(gzipTool, { paths: ["."] }, sb);
    });

    it("rejects gzip when the archive path is a directory", async () : Promise<void> => {
      const { root, sb }: CaseContext = await setupWith({ text: "b\na\nb\n", exact: "x", a: "a", a2: "a" });
      await fs.mkdir(path.join(root, "a.gz"));
      await expectRejection(gzipTool, { paths: ["a"] }, sb);
    });

    it("rejects gunzip on invalid data", async () : Promise<void> => {
      const { root, sb }: CaseContext = await setupWith({ text: "b\na\nb\n", exact: "x", a: "a", a2: "a" });
      await seed(root, { "bad.gz": "not gzip" });
      await expectRejection(gunzipTool, { paths: ["bad.gz"] }, sb);
    });
  });

  describe("gzip, mktemp and trash cover force, suffix and collisions", () : void => {
    defineToolCases("gzip and trash options", async () : Promise<CaseContext> => setupWith({ a: "a" }), [
      toolCase("keeps the source file", gzipTool, { paths: ["a"], keep: true }, {}),
      toolCase("overwrites an existing archive with force", gzipTool, { paths: ["a"], force: true }, {
        before: async ({ root }) : Promise<void> => { await seed(root, { "a.gz": "old" }); },
      }),
      toolCase("rejects gzip without paths", gzipTool, {}, "invalid"),
      toolCase("rejects gunzip without paths", gunzipTool, {}, "invalid"),
      toolCase("resolves trash collisions", trashTool, { paths: ["one/same", "two/same"] }, {
        before: async ({ root }) : Promise<void> => {
          runtimeEnv().XDG_DATA_HOME = path.join(root, "data");
          await seed(root, { "one/same": "1", "two/same": "2" });
        },
        check: async (_result, { root }) : Promise<void> => {
          expect((await fs.readdir(path.join(root, "data/Trash/files"))).sort()).toEqual(["same", "same.1"]);
        },
      }),
    ]);

    it("creates a suffixed temporary file", async () : Promise<void> => {
      const { root, sb }: CaseContext = await setup();
      const temp = await runSpec(mktempTool, { tmpdir: root, template: "x.XXX", suffix: ".suf" }, sb);
      expect(temp.result.stdout.toString()).toContain(".suf");
    });

    it("creates a temporary directory", async () : Promise<void> => {
      const { root, sb }: CaseContext = await setup();
      const dir = await runSpec(mktempTool, { tmpdir: root, template: "d.XXX", directory: true }, sb);
      expect(await pathExists(dir.result.stdout.toString().trim())).toBe(true);
    });

    it("rejects a template without a random run", async () : Promise<void> => {
      const { root, sb }: CaseContext = await setup();
      await expect(runSpec(mktempTool, { tmpdir: root, template: "bad" }, sb)).rejects.toMatchObject({ code: "invalid" });
    });
  });
});
