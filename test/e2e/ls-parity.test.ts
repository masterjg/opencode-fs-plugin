import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Sandbox } from "../../src/core/sandbox.js";
import { lsTool } from "../../src/tools/ls.js";
import { makeSandbox, runSpec } from "../helpers.js";

/** A single ls invocation with the expectations applied to its output. */
interface LsRow {
  /** Identifies the row when a later checker compares against its output. */
  id: string;
  flags: Readonly<Record<string, unknown>>;
  match?: RegExp;
  contains?: string;
  excludes?: string;
  check?: (stdout: string, outputs: Readonly<Record<string, string>>) => void;
}

/** A named parity test and the rows it runs in order. */
interface LsSuite {
  name: string;
  files?: Readonly<Record<string, string>>;
  rows: readonly LsRow[];
}

/**
 * Counts the whitespace-separated fields of the first non-total line.
 *
 * @param value -
 * @returns
 */
const fieldCount = (value: string): number => {
  const line: string | undefined = value.split("\n").find((entry: string) : boolean => !entry.startsWith("total "));
  if (line === undefined) throw new Error("expected a non-total line");
  return line.trim().split(/\s+/).length;
};

/**
 * Returns the position of a name among the listing lines.
 *
 * @param stdout -
 * @param name -
 * @returns
 */
function lineIndex(stdout: string, name: string): number {
  return stdout.trim().split("\n").indexOf(name);
}

/**
 * Asserts that an output omits one owner/group field of the long listing.
 *
 * @param stdout -
 * @param outputs -
 * @returns
 */
function fewerFieldsThanLong(stdout: string, outputs: Readonly<Record<string, string>>): void {
  expect(fieldCount(stdout)).toBeLessThan(fieldCount(outputs.long ?? ""));
}

/**
 * Asserts natural version ordering of the fixture names.
 *
 * @param stdout -
 * @returns
 */
function versionOrder(stdout: string): void {
  expect(lineIndex(stdout, "v1.2")).toBeLessThan(lineIndex(stdout, "v1.10"));
  expect(lineIndex(stdout, "a1")).toBeLessThan(lineIndex(stdout, "b1"));
}

const OMITTED_FIELDS: readonly ("noOwner" | "noGroup")[] = ["noOwner", "noGroup"];

const omissionRows: readonly LsRow[] = OMITTED_FIELDS.map((flag: "noOwner" | "noGroup") : LsRow => ({
  id: flag,
  flags: { long: true, [flag]: true },
  check: fewerFieldsThanLong,
}));

/**
 * Creates a sandbox seeded with the ls parity fixture entries.
 *
 * @param files - Extra entries keyed by fixture name.
 * @returns The sandbox.
 */
async function setup(files: Readonly<Record<string, string>> = {}): Promise<Sandbox> {
  const { root, sb } = await makeSandbox("fs-ls-parity-");
  const entries: Record<string, string> = {
    "a.log": "a",
    "b.txt": "b",
    "v1.10": "x",
    "v1.2": "x",
    b1: "x",
    a1: "x",
    ...files,
  };
  await fs.mkdir(path.join(root, "dir"));
  await Promise.all(Object.entries(entries).map(async ([name, body]) : Promise<void> => {
    await fs.writeFile(path.join(root, name), body);
  }));
  await fs.symlink("a.log", path.join(root, "link"));
  return sb;
}

/**
 * Registers one named parity test.
 *
 * @param name - Test name.
 * @param rows - Invocations to run in order.
 * @param files - Extra fixture entries keyed by name.
 * @returns The suite.
 */
function suite(name: string, rows: readonly LsRow[], files?: Readonly<Record<string, string>>): LsSuite {
  return files === undefined ? { name, rows } : { name, rows, files };
}

/**
 * Registers every parity suite as a test.
 *
 * @param suites -
 * @returns
 */
function describeSuites(suites: readonly LsSuite[]): void {
  describe("ls parity flags", () : void => {
    suites.forEach((suite: LsSuite) : void => {
      it(suite.name, async () : Promise<void> => {
        const sb: Sandbox = await setup(suite.files);
        const outputs: Record<string, string> = {};
        for (const row of suite.rows) {
          const { result } = await runSpec(lsTool, row.flags, sb);
          const stdout: string = result.stdout.toString();
          outputs[row.id] = stdout;
          if (row.match !== undefined) expect(stdout).toMatch(row.match);
          if (row.contains !== undefined) expect(stdout).toContain(row.contains);
          if (row.excludes !== undefined) expect(stdout).not.toContain(row.excludes);
          row.check?.(stdout, outputs);
        }
      });
    });
  });
}

const SUITES: readonly LsSuite[] = [
  suite(
    "supports block sizes, numeric ids, owner/group omission and quoting",
    [
      { id: "sized", flags: { size: true }, match: /^\d+ /m },
      { id: "numeric", flags: { numericIds: true }, match: /^[-dl].*\s\d+\s\d+\s/ },
      { id: "long", flags: { long: true } },
      ...omissionRows,
      {
        id: "longSized",
        flags: { long: true, size: true, human: true },
        match: /\d+(?:\.\d+)?[KMG]? /,
      },
      { id: "quoted", flags: { quote: true }, contains: '"a.log"' },
    ],
  ),
  suite(
    "supports slash, version, extension and directory-first sorting",
    [
      { id: "slash", flags: { slash: true }, contains: "dir/" },
      { id: "version", flags: { versionSort: true }, check: versionOrder },
      { id: "extension", flags: { extensionSort: true }, check: (stdout: string) : void => {
        expect(lineIndex(stdout, "z.md")).toBeLessThan(lineIndex(stdout, "b.txt"));
      } },
      { id: "grouped", flags: { groupDirectoriesFirst: true }, check: (stdout: string) : void => {
        expect(stdout.split("\n")[0]).toBe("dir");
      } },
    ],
    { "z.md": "z" },
  ),
  suite(
    "supports timestamp styles and hide/ignore filters",
    [
      { id: "longIso", flags: { long: true, timeStyle: "long-iso" }, match: /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/ },
      { id: "full", flags: { long: true, fullTime: true }, match: /\+0000 / },
      { id: "fullIso", flags: { long: true, timeStyle: "full-iso" }, match: /\+0000 / },
      { id: "iso", flags: { long: true, timeStyle: "iso" }, match: /\d{2}-\d{2} \d{2}:\d{2}/ },
      { id: "locale", flags: { long: true, timeStyle: "locale" }, match: /[A-Z][a-z]{2} / },
      { id: "hidden", flags: { hide: ["*.log"] }, excludes: "a.log" },
      { id: "emptyPatterns", flags: { hide: [], ignore: [] }, contains: "a.log" },
      { id: "ignored", flags: { ignore: ["*.txt"] }, excludes: "b.txt" },
    ],
  ),
];

describeSuites(SUITES);
