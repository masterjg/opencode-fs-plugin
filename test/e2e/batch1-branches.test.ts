import { describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { arTool } from "../../src/tools/ar.js";
import { commTool } from "../../src/tools/comm.js";
import { cpioTool } from "../../src/tools/cpio.js";
import { dateTool, localIso } from "../../src/tools/date.js";
import { ddTool } from "../../src/tools/dd.js";
import { findmntTool } from "../../src/tools/findmnt.js";
import { foldTool } from "../../src/tools/fold.js";
import { nlTool } from "../../src/tools/nl.js";
import { pasteTool } from "../../src/tools/paste.js";
import { pgrepTool } from "../../src/tools/pgrep.js";
import { psTool } from "../../src/tools/ps.js";
import { shufTool } from "../../src/tools/shuf.js";
import { splitTool } from "../../src/tools/split.js";
import { stringsTool } from "../../src/tools/strings.js";
import { tacTool } from "../../src/tools/tac.js";
import { pretty } from "../../src/tools/uptime.js";
import { type CaseContext, defineToolCases, toolCase, type ToolCase } from "../cases.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";
import { runtimeCleanups } from "../setup-runtime.js";

/**
 * Builds a `before` hook that writes fixture files.
 *
 * @param files - Fixture file names and their contents.
 * @returns The hook that writes every file.
 */
function seed(files: Readonly<Record<string, string | Buffer>>): (context: CaseContext) => Promise<void> {
  return async ({ root }: CaseContext) : Promise<void> => {
    await Promise.all(Object.entries(files).map(
      async ([name, content]) : Promise<void> => {
        await fs.writeFile(path.join(root, name), content);
      },
    ));
  };
}

/**
 * Builds a `before` hook that writes one concatenated binary fixture.
 *
 * @param name - Relative fixture file name.
 * @param parts - Ordered archive fragments.
 * @returns The hook that writes the fixture.
 */
function seedArchive(name: string, parts: readonly (string | Buffer)[]): (context: CaseContext) => Promise<void> {
  return seed({ [name]: Buffer.concat(parts.map((part: string | Buffer) : Buffer => Buffer.from(part))) });
}

/**
 * Kills one child process and waits for it to exit.
 *
 * @param child - Child process to stop.
 * @returns Nothing.
 */
async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited: Promise<unknown> = once(child, "exit");
  child.kill("SIGKILL");
  await exited;
}

/**
 * Builds one newc-format cpio member entry.
 *
 * @param name - Member name.
 * @param size - Member size in bytes.
 * @param mode - Member mode bits.
 * @returns The encoded member.
 */
function cpioEntry(name: string, size: number = 0, mode: number = 0o100644): Buffer {
  const fields: string = [
    1,
    mode,
    0,
    0,
    1,
    0,
    size,
    0,
    0,
    0,
    0,
    Buffer.byteLength(name) + 1,
    0,
  ]
    .map((value: number) : string => value.toString(8).padStart(8, "0"))
    .join("");
  const header: Buffer<ArrayBuffer> = Buffer.from(`070701${fields}`, "ascii");
  const nameBuffer: Buffer<ArrayBuffer> = Buffer.from(`${name}\0`, "utf8");
  const namePad: Buffer<ArrayBuffer> = Buffer.alloc((4 - (nameBuffer.length % 4)) % 4);
  return Buffer.concat([
    header,
    nameBuffer,
    namePad,
    Buffer.alloc(size),
    Buffer.alloc((4 - (size % 4)) % 4),
  ]);
}

/**
 * Builds one fixed-width `ar` member header.
 *
 * @param name - Member name.
 * @param size - Member size in bytes.
 * @param fields - Raw header fields; empty strings exercise the defaults.
 * @returns The 60-byte header text.
 */
function arHeader(name: string, size: number, fields: { mtime?: string; uid?: string; gid?: string; mode?: string } = {}): string {
  return [
    `${name}/`.padEnd(16, " "),
    (fields.mtime ?? "0").padStart(12, " ").slice(-12),
    (fields.uid ?? "0").padStart(6, " ").slice(-6),
    (fields.gid ?? "0").padStart(6, " ").slice(-6),
    (fields.mode ?? "100644").padStart(8, " ").slice(-8),
    String(size).padStart(10, " ").slice(-10),
    "`\n",
  ].join("");
}

/**
 * Asserts every duration branch of `pretty`.
 *
 * @returns Nothing.
 */
function expectUptime(): void {
  expect(pretty(0)).toBe("up 0 minutes");
  expect(pretty(90_000)).toBe("up 1 day, 1 hour, 0 minutes");
  expect(pretty(172_800 + 7_200 + 120)).toBe("up 2 days, 2 hours, 2 minutes");
  expect(pretty(86_460)).toBe("up 1 day, 1 minute");
}

/**
 * Creates the sandbox context for one case.
 *
 * @returns The fixture context.
 */
const setup: () => Promise<CaseContext> = async () : Promise<CaseContext> => makeSandbox("fs-batch1-branches-");

/** A fixed local clock whose UTC offset is forced to minus two hours. */
const FAKE_DATE: Date = Object.assign(new Date(2020, 0, 2, 3, 4, 5), { getTimezoneOffset: () : number => 120 });

/** Suite table: one row per branch this suite covers. */
const CASES: readonly ToolCase[] = [
  toolCase("handles empty inputs and missing-newline records: tac reads empty stdin", tacTool, {}, { stdin: "", stdoutEquals: "" }),
  toolCase("handles empty inputs and missing-newline records: shuf reads empty stdin", shufTool, {}, { stdin: "", stdoutEquals: "" }),
  toolCase("handles empty inputs and missing-newline records: paste serial reads empty stdin", pasteTool, { serial: true }, { stdin: "", stdoutEquals: "" }),
  toolCase("handles empty inputs and missing-newline records: nl numbers a last line without a newline", nlTool, {}, { stdin: "a", stdoutEquals: "     1\ta" }),
  toolCase("handles empty inputs and missing-newline records: strings drops runs below the minimum length", stringsTool, { minLength: 10 }, { stdin: "short", stdoutEquals: "" }),
  toolCase("handles empty inputs and missing-newline records: fold wraps a long line", foldTool, {}, { stdin: `${"x".repeat(90)}\n`, check: (result: RunSpecResult<never>) : void => { expect(result.result.stdout.toString().split("\n").filter(Boolean)).toHaveLength(2); } }),
  toolCase("handles empty inputs and missing-newline records: fold breaks at spaces", foldTool, { width: 3, spaces: true }, { stdin: "abcdefgh ij\n", stdoutEquals: "abc\ndef\ngh \nij\n" }),
  toolCase("handles empty inputs and missing-newline records: split an empty file by bytes", splitTool, { input: "empty", prefix: "b", bytes: 4 }, { before: seed({ empty: "" }), metadata: { chunks: 1 } }),
  toolCase("handles empty inputs and missing-newline records: split an empty file by lines", splitTool, { input: "empty", prefix: "l", lines: 2 }, { before: seed({ empty: "" }), metadata: { chunks: 1 } }),
  toolCase("handles empty inputs and missing-newline records: split a file without a final newline", splitTool, { input: "noeol", prefix: "n", lines: 1 }, { before: seed({ noeol: "a\nb" }), metadata: { chunks: 2 } }),
  toolCase("covers dd limits and comm read failures: dd limits the copy count", ddTool, { input: "data", blockSize: 2, count: 1 }, { before: seed({ data: "0123456789" }), metadata: { bytes: 2 } }),
  toolCase("covers dd limits and comm read failures: dd skips past the end", ddTool, { input: "data", output: "empty-out", blockSize: 4, skip: 5 }, { before: seed({ data: "0123456789" }), metadata: { bytes: 0 } }),
  toolCase("covers dd limits and comm read failures: comm rejects a directory input", commTool, { left: "dir", right: "data" }, { before: async ({ root }: CaseContext) : Promise<void> => { await fs.writeFile(path.join(root, "data"), "0123456789"); await fs.mkdir(path.join(root, "dir")); }, error: "not-file" }),
  toolCase("covers dd limits and comm read failures: comm compares empty files", commTool, { left: "empty1", right: "empty2" }, { before: seed({ empty1: "", empty2: "" }), stdoutEquals: "" }),
  toolCase("covers date defaults, findmnt headers and uptime durations: date defaults to ISO output", dateTool, {}, { stdoutMatches: /^\d{4}-\d{2}-\d{2}T/, check: () : void => { expect(localIso(FAKE_DATE)).toBe("2020-01-02T03:04:05-02:00"); } }),
  toolCase("covers date defaults, findmnt headers and uptime durations: findmnt prints the default header", findmntTool, {}, { stdoutContains: "TARGET SOURCE FSTYPE OPTIONS", check: expectUptime }),
  toolCase("skips symbol tables and defaults blank ar fields: ar lists a blank member header", arTool, { mode: "list", archive: "blank.a" }, { before: seedArchive("blank.a", ["!<arch>\n", arHeader("/", 0), arHeader("b.txt", 0, { mtime: "", uid: "", gid: "", mode: "" })]), stdoutEquals: "b.txt\n" }),
  toolCase("skips symbol tables and defaults blank ar fields: ar extracts a blank member header", arTool, { mode: "extract", archive: "blank.a" }, { before: seedArchive("blank.a", ["!<arch>\n", arHeader("/", 0), arHeader("b.txt", 0, { mtime: "", uid: "", gid: "", mode: "" })]), metadata: { extracted: 1 } }),
  toolCase("rejects truncated and unsafe ar archives: ar rejects a truncated member", arTool, { mode: "list", archive: "trunc.a" }, { before: seed({ "trunc.a": `!<arch>\n${arHeader("a", 99)}` }), error: "archive" }),
  toolCase("rejects truncated and unsafe ar archives: ar rejects a traversal member", arTool, { mode: "extract", archive: "evil.a" }, { before: seedArchive("evil.a", ["!<arch>\n", arHeader("../evil", 0)]), error: "archive" }),
  toolCase("handles cpio truncation, bad magic and unsafe members: cpio rejects a truncated header", cpioTool, { mode: "list", archive: "short.cpio" }, { before: seed({ "short.cpio": "070701" }), error: "archive" }),
  toolCase("handles cpio truncation, bad magic and unsafe members: cpio rejects bad magic", cpioTool, { mode: "list", archive: "bad.cpio" }, { before: seed({ "bad.cpio": Buffer.alloc(110, 0x20) }), error: "archive" }),
  toolCase("handles cpio truncation, bad magic and unsafe members: cpio rejects a traversal member", cpioTool, { mode: "extract", archive: "evil.cpio", directory: "out" }, { before: seedArchive("evil.cpio", [cpioEntry("../evil"), cpioEntry("TRAILER!!!")]), error: "archive" }),
  toolCase("handles cpio truncation, bad magic and unsafe members: cpio lists a member created from stdin", cpioTool, { mode: "list", archive: "stdin.cpio" }, { before: async ({ sb }: CaseContext) : Promise<void> => { await runSpec(cpioTool, { mode: "create", archive: "stdin.cpio", input: "x" }, sb); }, stdoutEquals: "stdin\n" }),
  toolCase("handles cpio truncation, bad magic and unsafe members: cpio lists a member created from paths", cpioTool, { mode: "list", archive: "plain.cpio" }, { before: async ({ root, sb }: CaseContext) : Promise<void> => { await fs.writeFile(path.join(root, "file"), "x"); await runSpec(cpioTool, { mode: "create", archive: "plain.cpio", paths: ["file"] }, sb); }, stdoutEquals: "file\n" }),
  toolCase("handles cpio truncation, bad magic and unsafe members: cpio extracts a plain member", cpioTool, { mode: "extract", archive: "plain.cpio" }, { before: async ({ root, sb }: CaseContext) : Promise<void> => { await fs.writeFile(path.join(root, "file"), "x"); await runSpec(cpioTool, { mode: "create", archive: "plain.cpio", paths: ["file"] }, sb); }, metadata: { extracted: 1 } }),
];

defineToolCases("batch1 branches", setup, CASES);

describe("process branch coverage", () : void => {
  it("sorts multiple processes and filters case-insensitively", async () : Promise<void> => {
    const { sb }: CaseContext = await setup();
    const first: ChildProcess = spawn("sleep", ["60"], { stdio: "ignore" });
    const second: ChildProcess = spawn("sleep", ["60"], { stdio: "ignore" });
    runtimeCleanups().push(async () : Promise<void> => {
      await stop(first);
      await stop(second);
    });
    const newest: RunSpecResult<unknown> = await runSpec(pgrepTool, { pattern: "sleep 60", full: true, newest: true }, sb);
    expect(newest.result.metadata.matched).toBe(1);
    expect([first.pid, second.pid]).toContain(Number(newest.result.stdout.toString().trim()));
    const oldest: RunSpecResult<unknown> = await runSpec(pgrepTool, { pattern: "SLEEP 60", full: true, ignoreCase: true, oldest: true }, sb);
    expect(oldest.result.metadata.matched).toBe(1);
    const sorted: RunSpecResult<unknown> = await runSpec(psTool, { pids: [process.pid, first.pid as number], sortBy: "rss", noHeader: true }, sb);
    expect(sorted.result.metadata.processes).toBe(2);
    const byStart: RunSpecResult<unknown> = await runSpec(psTool, { pids: [process.pid, first.pid as number], sortBy: "start", noHeader: true }, sb);
    expect(byStart.result.metadata.processes).toBe(2);
    const none: RunSpecResult<unknown> = await runSpec(psTool, { command: "no-such-process-xyz", noHeader: true }, sb);
    expect(none.result.stdout.toString()).toBe("");
  });
});
