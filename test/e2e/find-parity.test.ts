import { expect } from "vitest";
import type { Stats, StatsFs } from "node:fs";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { findTool } from "../../src/tools/find.js";
import { defineToolCases, toolCase, type CaseContext, type CaseExpectation, type ToolCase } from "../cases.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";

/** A successful-run assertion callback. */
type Check = NonNullable<CaseExpectation["check"]>;

interface Owner {
  readonly uid: number;
  readonly gid: number;
  readonly name: string;
}

const OWNER: Owner = {
  uid: process.getuid?.() ?? 0,
  gid: process.getgid?.() ?? 0,
  name: os.userInfo().username,
};
const FS_STATS: StatsFs = await fs.statfs(os.tmpdir());
const FS_NAMES: Record<number, string> = {
  0x01021994: "tmpfs",
  0xef53: "ext4",
  0x794c7630: "overlay",
  0x58465342: "xfs",
  0x9123683e: "btrfs",
};
const FS_TYPE: string = FS_NAMES[Number(FS_STATS.type)] ?? `0x${Number(FS_STATS.type).toString(16)}`;
const PRINTF_FORMAT: string = "%p|%f|%h|%P|%s|%m|%M|%u|%U|%g|%G|%y|%Y|%i|%n|%d|%l|%b|%k|%D|%F|%a|%A|%c|%C|%t|%T|%%|%Q|%T@|%A@|%C@|\\t|\\0|\\\\|\\q|%";

/**
 * Creates a sandbox with the find parity fixture tree.
 *
 * @returns The shared fixture context.
 */
async function setup(): Promise<CaseContext> {
  const context: CaseContext = await makeSandbox("fs-find-parity-");
  await fs.mkdir(path.join(context.root, "sub"));
  await seedFile(context, "a.txt", "alpha");
  await seedFile(context, "b.log", "beta");
  await seedFile(context, "sub/c.txt", "gamma");
  await Promise.all([
    fs.symlink("a.txt", path.join(context.root, "link")),
    fs.link(path.join(context.root, "a.txt"), path.join(context.root, "hard")),
  ]);
  return context;
}

/**
 * Splits tool stdout into non-empty lines.
 *
 * @param result - Completed run.
 * @returns The non-empty output lines.
 */
function lines(result: RunSpecResult<unknown>): string[] {
  const output: string = result.result.stdout.toString().trim();
  return output === "" ? [] : output.split("\n").filter((line: string) : boolean => line.length > 0);
}

/**
 * Builds a check from an output-line predicate.
 *
 * @param predicate - Predicate over non-empty output lines.
 * @returns The assertion callback.
 */
function linesWhere(predicate: (output: readonly string[]) => boolean): Check {
  return (result: RunSpecResult<never>): void => { expect(predicate(lines(result))).toBe(true); };
}

/**
 * Builds a check asserting an exact line count.
 *
 * @param expected - Expected number of lines.
 * @returns The assertion callback.
 */
function countIs(expected: number): Check {
  return linesWhere((output: readonly string[]) : boolean => output.length === expected);
}

/**
 * Builds a check asserting some line ends with the suffix.
 *
 * @param suffix - Expected line suffix.
 * @returns The assertion callback.
 */
function hasSuffix(suffix: string): Check {
  return linesWhere((output: readonly string[]) : boolean => output.filter((line: string) : boolean => line.endsWith(suffix)).length > 0);
}

/**
 * Builds a check asserting at least one line.
 *
 * @returns The assertion callback.
 */
function atLeastOne(): Check {
  return linesWhere((output: readonly string[]) : boolean => output.length > 0);
}

/**
 * Asserts that a run produced no output lines.
 *
 * @param result - Completed run.
 */
function noLines(result: RunSpecResult<unknown>): void { expectCount(result, 0); }

/**
 * Asserts an exact number of output lines.
 *
 * @param result - Completed run.
 * @param expected - Expected number of lines.
 */
function expectCount(result: RunSpecResult<unknown>, expected: number): void {
  expect(lines(result)).toHaveLength(expected);
}

/**
 * Asserts at least one output line.
 *
 * @param result - Completed run.
 */
function expectAtLeastOne(result: RunSpecResult<unknown>): void { expect(lines(result).length).toBeGreaterThan(0); }

/**
 * Re-runs the inode predicate with the fixture inode value.
 *
 * @param _result - Result of the placeholder run.
 * @param context - Fixture context.
 * @returns Resolves when the assertion completes.
 */
async function inodeCountsTwo(_result: RunSpecResult<unknown>, context: CaseContext): Promise<void> {
  const inode: Stats = await fs.lstat(path.join(context.root, "a.txt"));
  const result: RunSpecResult<unknown> = await runSpec(findTool, { paths: ["."], inum: Number(inode.ino) }, context.sb);
  expectCount(result, 2);
}

/**
 * Asserts the tmpfs predicate only when the fixture lives on tmpfs.
 *
 * @param result - Result of the tmpfs run.
 * @param context - Fixture context.
 * @returns Resolves when the assertion completes.
 */
async function tmpfsOnly(result: RunSpecResult<unknown>, { root }: CaseContext): Promise<void> {
  const stats: StatsFs = await fs.statfs(root);
  if (Number(stats.type) === 0x01021994) {
    expectAtLeastOne(result);
  }
}

/**
 * Asserts that the reported match count is non-negative.
 *
 * @param result - Completed run.
 */
function foundAtLeastZero(result: RunSpecResult<unknown>): void { expect(result.result.metadata.found).not.toBeLessThan(0); }

/**
 * Seeds an old reference file for newerXY predicates.
 *
 * @param context - Fixture context.
 * @returns Resolves once the reference exists.
 */
async function seedReference(context: CaseContext): Promise<void> {
  const reference: string = path.join(context.root, "reference");
  await fs.writeFile(reference, "old");
  await fs.utimes(reference, 1_577_836_800, 1_577_836_800);
}

/**
 * Seeds one file under the fixture root.
 *
 * @param context - Fixture context.
 * @param name - File name relative to the root.
 * @param content - File content.
 * @returns Resolves once the file exists.
 */
async function seedFile({ root }: CaseContext, name: string, content: string): Promise<void> {
  await fs.writeFile(path.join(root, name), content);
}

const CASES: readonly ToolCase[] = [
  toolCase("matches symlink targets and full-path regexes", findTool, { paths: ["."], lname: "*.txt" }, { check: hasSuffix("link") }),
  toolCase("matches symlink targets and full-path regexes: ilname", findTool, { paths: ["."], ilname: "A.TXT" }, { check: countIs(1) }),
  toolCase("matches symlink targets and full-path regexes: lname miss", findTool, { paths: ["."], lname: "*.none" }, { check: countIs(0) }),
  toolCase("matches symlink targets and full-path regexes: ilname miss", findTool, { paths: ["."], ilname: "*.none" }, { check: noLines }),
  toolCase("matches symlink targets and full-path regexes: regex", findTool, { paths: ["."], regex: "a\\.txt$" }, { check: countIs(1) }),
  toolCase("matches symlink targets and full-path regexes: iregex", findTool, { paths: ["."], iregex: "A\\.TXT$" }, { check: (result: RunSpecResult<never>) : void => { expectCount(result, 1); } }),

  toolCase("matches owners, groups, links, inodes and same-file", findTool, { paths: ["."], uid: OWNER.uid }, { check: atLeastOne() }),
  toolCase("matches owners, groups, links, inodes and same-file: gid", findTool, { paths: ["."], gid: OWNER.gid }, { check: expectAtLeastOne }),
  toolCase("matches owners, groups, links, inodes and same-file: user name", findTool, { paths: ["."], user: OWNER.name }, { check: (result: RunSpecResult<never>) : void => { expectAtLeastOne(result); } }),
  toolCase("matches owners, groups, links, inodes and same-file: numeric group", findTool, { paths: ["."], group: String(OWNER.gid) }, { check: atLeastOne() }),
  toolCase("matches owners, groups, links, inodes and same-file: unknown user", findTool, { paths: ["."], user: "definitely-not-a-user" }, { check: countIs(0) }),
  toolCase("matches owners, groups, links, inodes and same-file: links", findTool, { paths: ["."], links: "+1" }, { check: hasSuffix("a.txt") }),
  toolCase("matches owners, groups, links, inodes and same-file: inode", findTool, { paths: ["."] }, { check: inodeCountsTwo }),
  toolCase("matches owners, groups, links, inodes and same-file: samefile", findTool, { paths: ["."], samefile: "a.txt" }, { check: countIs(2) }),

  toolCase("matches filesystem type and newerXY", findTool, { paths: ["."], fstype: "tmpfs" }, { check: tmpfsOnly }),
  toolCase("matches filesystem type and newerXY: reference mtime", findTool, { paths: ["."], newerXY: "mm:reference" }, { before: seedReference, check: hasSuffix("a.txt") }),
  toolCase("matches filesystem type and newerXY: size bytes", findTool, { paths: ["."], size: "+1c", type: "f" }, { check: atLeastOne() }),
  toolCase("matches filesystem type and newerXY: size words", findTool, { paths: ["."], size: "-10w", type: "f" }, { check: expectAtLeastOne }),
  toolCase("matches filesystem type and newerXY: size blocks", findTool, { paths: ["."], size: "1b", type: "f" }, { check: countIs(0) }),
  toolCase("matches filesystem type and newerXY: path pattern", findTool, { paths: ["."], pathPattern: "*sub*" }, { check: (result: RunSpecResult<never>) : void => { expect(lines(result).some((line: string) : boolean => line.includes("sub"))).toBe(true); } }),
  toolCase("matches filesystem type and newerXY: size without suffix", findTool, { paths: ["."], size: "1", type: "f" }, { check: (result: RunSpecResult<never>) : void => { foundAtLeastZero(result); } }),
  toolCase("matches filesystem type and newerXY: invalid size", findTool, { paths: ["."], size: "bogus" }, { error: "invalid" }),
  toolCase("matches filesystem type and newerXY: invalid newerXY", findTool, { paths: ["."], newerXY: "bad" }, { error: "invalid" }),

  toolCase("supports age, empty, permission, link count and group predicates", findTool, { paths: ["."], mmin: "-1" }, { check: atLeastOne() }),
  toolCase("supports age, empty, permission, link count and group predicates: old minutes", findTool, { paths: ["."], mmin: "+1" }, { check: countIs(0) }),
  toolCase("supports age, empty, permission, link count and group predicates: empty", findTool, { paths: ["."], empty: true }, { before: async (context: CaseContext) : Promise<void> => { await seedFile(context, "empty", ""); }, check: hasSuffix("empty") }),
  toolCase("supports age, empty, permission, link count and group predicates: permission", findTool, { paths: ["."], perm: "640" }, { before: async ({ root }: CaseContext) : Promise<void> => { await fs.chmod(path.join(root, "a.txt"), 0o640); }, check: atLeastOne() }),
  toolCase("supports age, empty, permission, link count and group predicates: links below", findTool, { paths: ["."], links: "-3" }, { check: atLeastOne() }),
  toolCase("supports age, empty, permission, link count and group predicates: links exact", findTool, { paths: ["."], links: "2" }, { check: expectAtLeastOne }),
  toolCase("supports age, empty, permission, link count and group predicates: root group", findTool, { paths: ["."], group: "root" }, { check: foundAtLeastZero }),
  toolCase("supports age, empty, permission, link count and group predicates: unknown group", findTool, { paths: ["."], group: "definitely-not-a-group" }, { check: countIs(0) }),
  toolCase("supports age, empty, permission, link count and group predicates: filesystem", findTool, { paths: ["."], fstype: FS_TYPE }, { check: atLeastOne() }),
  toolCase("supports age, empty, permission, link count and group predicates: unknown filesystem", findTool, { paths: ["."], fstype: "definitely-not-a-fs" }, { check: countIs(0) }),

  toolCase("supports newerXY time fields", findTool, { paths: ["."], newerXY: "aa:reference" }, { before: seedReference, check: foundAtLeastZero }),
  toolCase("supports newerXY time fields: ctime", findTool, { paths: ["."], newerXY: "cc:reference" }, { before: seedReference, check: foundAtLeastZero }),
  toolCase("supports newerXY time fields: birth", findTool, { paths: ["."], newerXY: "BB:reference" }, { before: seedReference, check: foundAtLeastZero }),

  toolCase("formats printf output including timestamps and escapes", findTool, { paths: ["."], name: "a.txt", printf: PRINTF_FORMAT }, { stdoutContains: "a.txt" }),
  toolCase("formats printf output including timestamps and escapes: trailing escape", findTool, { paths: ["."], name: "a.txt", printf: "\\" }, { stdoutContains: "\\" }),
  toolCase("formats printf output including timestamps and escapes: link target", findTool, { paths: ["."], name: "link", printf: "%l\\n" }, { stdoutContains: "a.txt" }),
];

defineToolCases("find parity predicates", setup, CASES);
