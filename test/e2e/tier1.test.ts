import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { humanSize } from "../../src/core/format.js";
import { cpTool } from "../../src/tools/cp.js";
import { mvTool } from "../../src/tools/mv.js";
import { lsTool } from "../../src/tools/ls.js";
import { statTool } from "../../src/tools/stat.js";
import { touchTool } from "../../src/tools/touch.js";
import { truncateTool } from "../../src/tools/truncate.js";
import { lnTool } from "../../src/tools/ln.js";
import { readlinkTool } from "../../src/tools/readlink.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { hashTool } from "../../src/tools/hash.js";
import { duTool } from "../../src/tools/du.js";
import { dfTool } from "../../src/tools/df.js";
import { findTool } from "../../src/tools/find.js";
import { type CaseContext, type ToolCase, defineToolCases, toolCase } from "../cases.js";
import { makeSandbox, type RunSpecResult } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

/**
 * Creates the sandbox root for one case.
 *
 * @returns The fixture context.
 */
async function setup(): Promise<CaseContext> {
  return makeSandbox("fs-tier1-");
}

/** A fixture entry: file content, a directory, or a link to another entry. */
type FixtureValue = string | Buffer | null | { readonly symlink: string } | { readonly hardlink: string };

/**
 * Reports whether a fixture value is file content.
 *
 * @param value - Fixture value.
 * @returns Whether the value writes a file.
 */
function isFileValue(value: FixtureValue): value is string | Buffer {
  return typeof value === "string" || Buffer.isBuffer(value);
}

/**
 * Reports whether a fixture value is a link entry.
 *
 * @param value - Fixture value.
 * @returns Whether the value creates a link.
 */
function isLinkValue(value: FixtureValue): value is { readonly symlink: string } | { readonly hardlink: string } {
  return value !== null && !isFileValue(value);
}

/**
 * Creates the fixture entries below the sandbox root.
 *
 * A `null` value creates a directory, a string or buffer writes a file, and a
 * link entry creates a symbolic or hard link to another entry.
 *
 * @param root - Sandbox root.
 * @param entries - Relative paths mapped to their fixture value.
 * @returns Nothing.
 */
async function fixture(root: string, entries: Readonly<Record<string, FixtureValue>>): Promise<void> {
  const records: [string, FixtureValue][] = Object.entries(entries);
  for (const [name, value] of records) if (value === null) await fs.mkdir(path.join(root, name), { recursive: true });
  for (const [name, value] of records) if (isFileValue(value)) await fs.writeFile(path.join(root, name), value);
  for (const [name, value] of records) if (isLinkValue(value)) await createLink(root, name, value);
}

/**
 * Creates one symbolic or hard link below the sandbox root.
 *
 * @param root - Sandbox root.
 * @param name - Link path relative to the root.
 * @param value - Link entry.
 * @returns Nothing.
 */
async function createLink(root: string, name: string, value: { readonly symlink: string } | { readonly hardlink: string }): Promise<void> {
  const target: string = path.join(root, name);
  if ("symlink" in value) await fs.symlink(value.symlink, target);
  else await fs.link(path.join(root, value.hardlink), target);
}

/**
 * Returns the tool stdout text.
 *
 * @param result - Run result.
 * @returns The stdout text.
 */
function text(result: RunSpecResult<never>): string {
  return result.result.stdout.toString();
}

/**
 * Creates the find fixture tree with one old file.
 *
 * @param context - Fixture context.
 * @returns Nothing.
 */
async function findTree({ root }: CaseContext): Promise<void> {
  const past: Date = new Date("2020-01-01T00:00:00Z");
  await fixture(root, { "dir": null, "dir/sub": null, "dir/a.txt": "12345", "dir/b.log": "x" });
  await fs.utimes(path.join(root, "dir/a.txt"), past, past);
}

/**
 * Measures the allocated bytes of the du fixture.
 *
 * @param root - Sandbox root.
 * @returns Allocated bytes for the directory and its file.
 */
async function duAllocated(root: string): Promise<number> {
  const file: Stats = await fs.stat(path.join(root, "dir/a"));
  const dir: Stats = await fs.stat(path.join(root, "dir"));
  return (Number(file.blocks) + Number(dir.blocks)) * 512;
}

/**
 * Creates the truncate reference fixture.
 *
 * @param context - Fixture context.
 * @returns Nothing.
 */
async function referenceFixture({ root }: CaseContext): Promise<void> {
  await fixture(root, { "a": "12345", "ref": "1234567890" });
}

/** Fixture entries shared by the ls cases. */
const LS_FIXTURE: Readonly<Record<string, string | null>> = { "visible": "x", ".hidden": "x", "sub": null, "sub/child": "x" };

defineToolCases("cp and mv", setup, [
  toolCase("copies files and directories, preserving mode", cpTool, { sources: ["a.txt"], destination: "b.txt", preserve: true }, {
    before: async ({ root }) => {
      await fixture(root, { "a.txt": "alpha" });
      await fs.chmod(path.join(root, "a.txt"), 0o640);
    },
    file: { path: "b.txt", content: "alpha" },
    check: async (_result, { root }) => expect((await fs.stat(path.join(root, "b.txt"))).mode & 0o777).toBe(0o640),
  }),
  toolCase("copies directories recursively", cpTool, { sources: ["dir"], destination: "copy", recursive: true }, { before: ({ root }) => fixture(root, { "dir": null, "dir/sub": null, "dir/sub/file": "x" }), file: { path: "copy/sub/file", content: "x" } }),
  toolCase("copies multiple sources into a directory", cpTool, { sources: ["a", "b"], destination: "dest" }, { before: ({ root }) => fixture(root, { "a": "a", "b": "b", "dest": null }), exists: [{ path: "dest/a", value: true }, { path: "dest/b", value: true }] }),
  toolCase("rejects directory copies without recursion and self-copy", cpTool, { sources: ["dir"], destination: "x" }, { before: ({ root }) => fixture(root, { "dir": null }), error: "not-file" }),
  toolCase("rejects a recursive copy into itself", cpTool, { sources: ["dir"], destination: "dir/inner", recursive: true }, { before: ({ root }) => fixture(root, { "dir": null }), error: "invalid" }),
  toolCase("honors noClobber and archive symlinks", cpTool, { sources: ["a"], destination: "b", noClobber: true }, { before: ({ root }) => fixture(root, { "a": "new", "b": "old" }), file: { path: "b", content: "old" } }),
  toolCase("preserves symlinks in archive copies", cpTool, { sources: ["link"], destination: "link-copy", archive: true }, {
    before: async ({ root }) => {
      const outside: string = `${root}-outside`;
      runtimeRoots().push(outside);
      await fs.mkdir(outside);
      await fs.symlink(outside, path.join(root, "link"));
    },
    check: async (_result, { root }) => expect((await fs.lstat(path.join(root, "link-copy"))).isSymbolicLink()).toBe(true),
  }),
  toolCase("moves files and directories, including multiple sources", mvTool, { sources: ["a"], destination: "b" }, { before: ({ root }) => fixture(root, { "a": "a" }), exists: [{ path: "a", value: false }], file: { path: "b", content: "a" } }),
  toolCase("moves multiple sources into a directory", mvTool, { sources: ["b", "c"], destination: "dest" }, { before: ({ root }) => fixture(root, { "b": "b", "c": "c", "dest": null }), exists: [{ path: "dest/b", value: true }, { path: "dest/c", value: true }] }),
  toolCase("renames a directory", mvTool, { sources: ["dir"], destination: "renamed" }, { before: ({ root }) => fixture(root, { "dir": null }), exists: [{ path: "renamed", value: true }] }),
  toolCase("refuses moving the sandbox root", mvTool, { sources: ["."], destination: "x" }, "outside"),
]);

const LS_STAT_CASES: ToolCase[] = [
  toolCase("lists names, hidden entries, long form and recursive output", lsTool, {}, { before: ({ root }) => fixture(root, LS_FIXTURE), stdoutContains: "visible", check: (result) => expect(text(result)).not.toContain(".hidden") }),
  toolCase("lists hidden, long and classified entries", lsTool, { all: true, long: true, human: true, classify: true }, {
    before: ({ root }) => fixture(root, LS_FIXTURE),
    check: (result) => { const out: string = text(result); expect(out).toContain("total"); expect(out).toContain(".hidden"); expect(out).toContain("sub/"); },
  }),
  toolCase("lists recursively", lsTool, { recursive: true }, { before: ({ root }) => fixture(root, LS_FIXTURE), stdoutContains: "child" }),
  toolCase("supports directory, inode, sort and one-per-line options", lsTool, { sortBy: "size", reverse: true, inode: true, onePerLine: true }, { before: ({ root }) => fixture(root, { "big": Buffer.alloc(100), "small": "x" }), check: (result) => expect(text(result).split("\n")[0]).toContain("big") }),
  toolCase("lists a single file in long form", lsTool, { paths: ["big"], long: true }, { before: ({ root }) => fixture(root, { "big": Buffer.alloc(100) }), stdoutContains: "big" }),
  toolCase("formats default and custom stat output", statTool, { paths: ["a"] }, { before: ({ root }) => fixture(root, { "a": "hello" }), check: (result) => { const out: string = text(result); expect(out).toContain("regular file"); expect(out).toContain("Size: 5"); } }),
  toolCase("expands a custom stat format", statTool, { paths: ["a"], format: "%n|%s|%F|%a|%U|%G|%i|%h|%x|%X|%y|%Y|%z|%Z|%t|%T|%L|%%|%n|%t|%\\" }, { before: ({ root }) => fixture(root, { "a": "hello" }), check: (result) => { const out: string = text(result); expect(out).toContain("a|5|regular file"); expect(out).toContain("%"); } }),
  toolCase("reports filesystem information", statTool, { paths: ["a"], filesystem: true }, { before: ({ root }) => fixture(root, { "a": "hello" }), stdoutContains: "Block size" }),
  toolCase("lists a directory entry itself", lsTool, { paths: ["."], directory: true, long: true }, { stdoutContains: "." }),
];
defineToolCases("ls and stat", setup, LS_STAT_CASES);

/**
 * Builds the touch and truncate cases.
 *
 * @returns The case table.
 */
const TOUCH_CASES: () => ToolCase[] = () => [
  toolCase("creates files and updates times", touchTool, { paths: ["new"], date: "2020-01-02T03:04:05Z" }, { check: async (_result, { root }) => expect((await fs.stat(path.join(root, "new"))).mtime.toISOString()).toBe("2020-01-02T03:04:05.000Z") }),
  toolCase("updates access time only", touchTool, { paths: ["new"], accessOnly: true }, { before: ({ root }) => fixture(root, { "new": "x" }), exists: [{ path: "new", value: true }] }),
  toolCase("updates modify time from a reference", touchTool, { paths: ["new"], modifyOnly: true, reference: "new" }, { before: ({ root }) => fixture(root, { "new": "x" }), exists: [{ path: "new", value: true }] }),
  toolCase("does not create a missing file with noCreate", touchTool, { paths: ["missing"], noCreate: true }, { exists: [{ path: "missing", value: false }] }),
  toolCase("applies a timestamp", touchTool, { paths: ["new"], timestamp: "200102030405.06" }, { before: ({ root }) => fixture(root, { "new": "x" }), exists: [{ path: "new", value: true }] }),
  toolCase("rejects an invalid date", touchTool, { paths: ["x"], date: "nope" }, "invalid"),
  toolCase("rejects an invalid timestamp", touchTool, { paths: ["x"], timestamp: "bad" }, "invalid"),
  toolCase("resizes files absolutely, relatively and by reference", truncateTool, { paths: ["a"], size: "2" }, { before: ({ root }) => fixture(root, { "a": "12345" }), check: async (_result, { root }) => expect((await fs.stat(path.join(root, "a"))).size).toBe(2) }),
  toolCase("grows a file relatively", truncateTool, { paths: ["a"], size: "+3" }, { before: ({ root }) => fixture(root, { "a": "12" }), check: async (_result, { root }) => expect((await fs.stat(path.join(root, "a"))).size).toBe(5) }),
  toolCase("shrinks a file relatively", truncateTool, { paths: ["a"], size: "-2" }, { before: ({ root }) => fixture(root, { "a": "12345" }), check: async (_result, { root }) => expect((await fs.stat(path.join(root, "a"))).size).toBe(3) }),
  toolCase("does not create a missing file with noCreate", truncateTool, { paths: ["missing"], noCreate: true, size: "1" }, { exists: [{ path: "missing", value: false }] }),
  toolCase("rejects a resize without size or reference", truncateTool, { paths: ["a"] }, { before: ({ root }) => fixture(root, { "a": "12345" }), error: "invalid" }),
  toolCase("rejects shrinking below zero", truncateTool, { paths: ["small"], size: "-2" }, { before: ({ root }) => fixture(root, { "small": "x" }), error: "invalid" }),
  toolCase("resizes from a reference file", truncateTool, { paths: ["a"], reference: "ref" }, { before: referenceFixture, check: async (_result, { root }) => expect((await fs.stat(path.join(root, "a"))).size).toBe(10) }),
];
defineToolCases("touch and truncate", setup, TOUCH_CASES());

defineToolCases("links and chmod", setup, [
  toolCase("creates and reads symbolic and hard links", lnTool, { sources: ["target"], destination: "sym", symbolic: true }, { before: ({ root }) => fixture(root, { "target": "x" }), check: async (_result, { root }) => expect((await fs.lstat(path.join(root, "sym"))).isSymbolicLink()).toBe(true) }),
  toolCase("reads a symbolic link", readlinkTool, { paths: ["sym"] }, { before: ({ root }) => fixture(root, { "target": "x", "sym": { symlink: "target" } }), stdoutContains: "target" }),
  toolCase("resolves a canonical symbolic link", readlinkTool, { paths: ["sym"], mode: "canonical" }, { before: ({ root }) => fixture(root, { "target": "x", "sym": { symlink: "target" } }), check: (result, { root }) => expect(text(result)).toContain(path.join(root, "target")) }),
  toolCase("resolves a dangling canonical target", readlinkTool, { paths: ["dangling"], mode: "canonical" }, { before: ({ root }) => fixture(root, { "dangling": { symlink: "missing-target" } }), check: (result, { root }) => expect(text(result)).toContain(path.join(root, "missing-target")) }),
  toolCase("rejects a symbolic link cycle", readlinkTool, { paths: ["cycle1"], mode: "canonical" }, { before: ({ root }) => fixture(root, { "cycle1": { symlink: "cycle2" }, "cycle2": { symlink: "cycle1" } }), error: "io" }),
  toolCase("reads an existing target without a newline", readlinkTool, { paths: ["sym"], mode: "existing", noNewline: true }, { before: ({ root }) => fixture(root, { "target": "x", "sym": { symlink: "target" } }), check: (result, { root }) => expect(text(result)).toBe(path.join(root, "target")) }),
  toolCase("reports a missing link target", readlinkTool, { paths: ["nope"], mode: "missing" }, { stdoutContains: "nope" }),
  toolCase("creates a hard link", lnTool, { sources: ["target"], destination: "hard" }, { before: ({ root }) => fixture(root, { "target": "x" }), check: async (_result, { root }) => expect((await fs.lstat(path.join(root, "hard"))).ino).toBe((await fs.lstat(path.join(root, "target"))).ino) }),
  toolCase("creates a relative symbolic link", lnTool, { sources: ["target"], destination: "rel", symbolic: true, relative: true }, { before: ({ root }) => fixture(root, { "target": "x" }), link: { path: "rel", target: "target" } }),
  toolCase("replaces a symbolic link with force", lnTool, { sources: ["target"], destination: "rel", symbolic: true, force: true }, {
    before: ({ root }) => fixture(root, { "target": "x", "rel": { symlink: "target" } }),
    link: { path: "rel", target: "target" },
  }),
  toolCase("rejects reading a regular file", readlinkTool, { paths: ["target"] }, { before: ({ root }) => fixture(root, { "target": "x" }), error: "not-file" }),
  toolCase("changes modes recursively and by reference", chmodTool, { paths: ["a"], mode: "600", changes: true }, { before: ({ root }) => fixture(root, { "a": "x" }), check: async (_result, { root }) => expect((await fs.stat(path.join(root, "a"))).mode & 0o777).toBe(0o600) }),
  toolCase("changes modes recursively", chmodTool, { paths: ["dir"], mode: "u=rwx,go=rx", recursive: true, verbose: true }, { before: ({ root }) => fixture(root, { "dir": null, "dir/b": "x" }), check: async (_result, { root }) => expect((await fs.stat(path.join(root, "dir/b"))).mode & 0o777).toBe(0o755) }),
  toolCase("rejects a change without a mode or reference", chmodTool, { paths: ["a"] }, { before: ({ root }) => fixture(root, { "a": "x" }), error: "invalid" }),
  toolCase("rejects an invalid mode", chmodTool, { paths: ["a"], mode: "bad" }, {
    before: ({ root }) => fixture(root, { "a": "x" }),
    error: "invalid",
  }),
  toolCase("changes modes by reference", chmodTool, { paths: ["dir/b"], reference: "a" }, {
    before: async ({ root }) => {
      await fixture(root, { "a": "x", "dir": null, "dir/b": "x" });
      await fs.chmod(path.join(root, "a"), 0o600);
    },
    check: async (_result, { root }) => expect((await fs.stat(path.join(root, "dir/b"))).mode & 0o777).toBe(0o600),
  }),
]);

const HASH_CASES: readonly ToolCase[] = Object.freeze([
  toolCase("hashes files, multiple files and stdin", hashTool, { files: ["a"] }, { before: ({ root }) => fixture(root, { "a": "hello" }), stdoutMatches: /^2cf24dba/ }),
  toolCase("tags an md5 hash", hashTool, { files: ["a"], algorithm: "md5", tag: true }, { before: ({ root }) => fixture(root, { "a": "hello" }), stdoutContains: "MD5 (a) =" }),
  toolCase("hashes stdin when no files are given", hashTool, { algorithm: "sha1" }, { stdin: "hello", stdoutContains: " -" }),
  toolCase("rejects a request without files or stdin", hashTool, {}, "invalid"),
  toolCase("reports disk usage and filesystem space", duTool, { paths: ["dir"], summarize: true, human: true }, { before: ({ root }) => fixture(root, { "dir": null, "dir/a": "12345", "dir/b": "12345" }), stdoutContains: "dir" }),
  toolCase("summarizes all entries with a total", duTool, { paths: ["dir"], all: true, total: true }, { before: ({ root }) => fixture(root, { "dir": null, "dir/a": "12345", "dir/b": "12345" }), stdoutContains: "total" }),
  toolCase("reports filesystem headers", dfTool, { human: true, printType: true }, { stdoutContains: "Filesystem" }),
  toolCase("reports inode usage", dfTool, { inodes: true }, { stdoutContains: "Inodes" }),
  toolCase("reports allocated blocks consistently for files and directories", duTool, { paths: ["dir"], summarize: true }, {
    before: ({ root }) => fixture(root, { "dir": null, "dir/a": "12345", "dir/hard": { hardlink: "dir/a" } }),
    check: async (result, { root }) => expect(text(result)).toBe(`${Math.ceil((await duAllocated(root)) / 1024)}\tdir\n`),
  }),
  toolCase("reports allocated blocks in human units", duTool, { paths: ["dir"], summarize: true, human: true }, {
    before: ({ root }) => fixture(root, { "dir": null, "dir/a": "12345", "dir/hard": { hardlink: "dir/a" } }),
    check: async (result, { root }) => expect(text(result)).toBe(`${humanSize(await duAllocated(root))}\tdir\n`),
  }),
  toolCase("finds by name, type, size, time, depth, perm and newer", findTool, { paths: ["dir"], name: "*.txt" }, { before: findTree, stdoutContains: "a.txt" }),
  toolCase("finds directories by type", findTool, { paths: ["dir"], type: "d" }, { before: findTree, stdoutContains: "dir/sub" }),
  toolCase("finds by size", findTool, { paths: ["dir"], size: "+1" }, { before: findTree, stdoutContains: "a.txt" }),
  toolCase("finds by modification time", findTool, { paths: ["dir"], mtime: "+1" }, { before: findTree, stdoutContains: "a.txt" }),
  toolCase("respects maxDepth", findTool, { paths: ["dir"], maxDepth: 0 }, { before: findTree, check: (result) => expect(text(result)).not.toContain("a.txt") }),
  toolCase("finds by permission bits", findTool, { paths: ["dir"], perm: "644" }, { before: findTree, stdoutContains: "a.txt" }),
  toolCase("finds entries newer than a file", findTool, { paths: ["dir"], newer: "dir/a.txt" }, { before: findTree, stdoutContains: "b.log" }),
  toolCase("separates results with NUL bytes", findTool, { paths: ["dir"], name: "*.txt", print0: true }, { before: findTree, stdoutContains: "\0" }),
  toolCase("finds empty files and directories", findTool, { paths: ["dir"], empty: true }, { before: findTree, stdoutContains: "sub" }),
]);
defineToolCases("hash, du, df and find", setup, HASH_CASES);
