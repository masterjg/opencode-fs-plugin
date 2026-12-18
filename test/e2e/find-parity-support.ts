import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import type { CaseContext, CaseExpectation } from "../cases.js";
import { magic0, magic0x01021994, magic1577836800, magic16, magic2 } from "../magic-numbers.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";
import { namedKey16, namedKey17, namedKey19, namedKey20, namedKey21 } from "../named-keys.js";
import type { Stats, StatsFs } from "node:fs";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { expect } from "vitest";
import { findTool } from "../../src/tools/find.js";

/** A successful-run assertion callback. */
export type Check = NonNullable<CaseExpectation["check"]>;

export interface Owner {
  readonly gid: number;
  readonly name: string;
  readonly uid: number;
}

const OWNER: Owner = {
  gid: process.getgid?.() ?? magic0,
  name: os.userInfo().username,
  uid: process.getuid?.() ?? magic0,
};
export const OWNER_INFO: Owner = OWNER;
const FS_STATS: StatsFs = await fs.statfs(os.tmpdir());
const FS_NAMES: Record<number, string> = {
  [namedKey16]: "xfs",
  [namedKey17]: "tmpfs",
  [namedKey19]: "overlay",
  [namedKey20]: "btrfs",
  [namedKey21]: "ext4",
};
export const FS_TYPE: string = FS_NAMES[FS_STATS.type] ?? `0x${FS_STATS.type.toString(magic16)}`;
export const PRINTF_FORMAT: string = "%p|%f|%h|%P|%s|%m|%M|%u|%U|%g|%G|%y|%Y|%i|%n|%d|%l|%b|%k|%D|%F|%a|%A|%c|%C|%t|%T|%%|%Q|%T@|%A@|%C@|\\t|\\0|\\\\|\\q|%";

/**
 * Seeds one file under the fixture root.
 *
 * @param context - Fixture context.
 * @param name - File name relative to the root.
 * @param content - File content.
 * @returns Resolves once the file exists.
 */
export const seedFile = async function seedFile({ root }: DeepReadonly<CaseContext>, name: string, content: string): Promise<void> {
  await fs.writeFile(path.join(root, name), content);
};

/**
 * Creates a sandbox with the find parity fixture tree.
 *
 * @returns The shared fixture context.
 */
export const setup = async function setup(): Promise<CaseContext> {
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
};

/**
 * Splits tool stdout into non-empty lines.
 *
 * @param result - Completed run.
 * @returns The non-empty output lines.
 */
export const lines = function lines(result: DeepReadonly<RunSpecResult<unknown>>): string[] {
  const output: string = result.result.stdout.toString().trim();
  return output === "" ? [] : output.split("\n").filter((line: string) : boolean => line.length > magic0);
};

/**
 * Builds a check from an output-line predicate.
 *
 * @param predicate - Predicate over non-empty output lines.
 * @returns The assertion callback.
 */
const linesWhere = function linesWhere(predicate: (output: readonly string[]) => boolean): Check {
  return (result: DeepReadonly<RunSpecResult<never>>): void => { expect(predicate(lines(result))).toBe(true); };
};

/**
 * Builds a check asserting an exact line count.
 *
 * @param expected - Expected number of lines.
 * @returns The assertion callback.
 */
export const countIs = function countIs(expected: number): Check {
  return linesWhere((output: readonly string[]) : boolean => output.length === expected);
};

/**
 * Builds a check asserting some line ends with the suffix.
 *
 * @param suffix - Expected line suffix.
 * @returns The assertion callback.
 */
export const hasSuffix = function hasSuffix(suffix: string): Check {
  return linesWhere((output: readonly string[]) : boolean => output.filter((line: string) : boolean => line.endsWith(suffix)).length > magic0);
};

/**
 * Builds a check asserting at least one line.
 *
 * @returns The assertion callback.
 */
export const atLeastOne = function atLeastOne(): Check {
  return linesWhere((output: readonly string[]) : boolean => output.length > magic0);
};

/**
 * Asserts an exact number of output lines.
 *
 * @param result - Completed run.
 * @param expected - Expected number of lines.
 */
export const expectCount = function expectCount(result: DeepReadonly<RunSpecResult<unknown>>, expected: number): void {
  expect(lines(result)).toHaveLength(expected);
};

/**
 * Asserts that a run produced no output lines.
 *
 * @param result - Completed run.
 */
export const noLines = function noLines(result: DeepReadonly<RunSpecResult<unknown>>): void { expectCount(result, magic0); };

/**
 * Asserts at least one output line.
 *
 * @param result - Completed run.
 */
export const expectAtLeastOne = function expectAtLeastOne(result: DeepReadonly<RunSpecResult<unknown>>): void { expect(lines(result).length).toBeGreaterThan(magic0); };

/**
 * Re-runs the inode predicate with the fixture inode value.
 *
 * @param placeholder - Result of the placeholder run.
 * @param context - Fixture context.
 * @returns Resolves when the assertion completes.
 */
export const inodeCountsTwo = async function inodeCountsTwo(placeholder: DeepReadonly<RunSpecResult<unknown>>, context: DeepReadonly<CaseContext>): Promise<void> {
  expect(placeholder).toBeDefined();
  const inode: Stats = await fs.lstat(path.join(context.root, "a.txt"));
  const result: RunSpecResult<unknown> = await runSpec(findTool, { inum: inode.ino, paths: ["."] }, context.sb);
  expectCount(result, magic2);
};

/**
 * Asserts the tmpfs predicate only when the fixture lives on tmpfs.
 *
 * @param result - Result of the tmpfs run.
 * @param context - Fixture context.
 * @returns Resolves when the assertion completes.
 */
export const tmpfsOnly = async function tmpfsOnly(result: DeepReadonly<RunSpecResult<unknown>>, { root }: DeepReadonly<CaseContext>): Promise<void> {
  const stats: StatsFs = await fs.statfs(root);
  if (stats.type === magic0x01021994) {
    expectAtLeastOne(result);
  }
};

/**
 * Asserts that the reported match count is non-negative.
 *
 * @param result - Completed run.
 */
export const foundAtLeastZero = function foundAtLeastZero(result: DeepReadonly<RunSpecResult<unknown>>): void { expect(result.result.metadata.found).not.toBeLessThan(magic0); };

/**
 * Seeds an old reference file for newerXY predicates.
 *
 * @param context - Fixture context.
 * @returns Resolves once the reference exists.
 */
export const seedReference = async function seedReference(context: DeepReadonly<CaseContext>): Promise<void> {
  const reference: string = path.join(context.root, "reference");
  await fs.writeFile(reference, "old");
  await fs.utimes(reference, magic1577836800, magic1577836800);
};
