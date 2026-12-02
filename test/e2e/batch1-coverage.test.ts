import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { base64Tool } from "../../src/tools/base64.js";
import { chownTool } from "../../src/tools/chown.js";
import { cpioTool } from "../../src/tools/cpio.js";
import { dateTool } from "../../src/tools/date.js";
import { ddTool } from "../../src/tools/dd.js";
import { findmntTool } from "../../src/tools/findmnt.js";
import { foldTool } from "../../src/tools/fold.js";
import { mountpointTool } from "../../src/tools/mountpoint.js";
import { nlTool } from "../../src/tools/nl.js";
import { odTool } from "../../src/tools/od.js";
import { pasteTool } from "../../src/tools/paste.js";
import { psTool } from "../../src/tools/ps.js";
import { revTool } from "../../src/tools/rev.js";
import { shufTool } from "../../src/tools/shuf.js";
import { splitTool } from "../../src/tools/split.js";
import { stringsTool } from "../../src/tools/strings.js";
import { syncTool } from "../../src/tools/sync.js";
import { tacTool } from "../../src/tools/tac.js";
import { type CaseContext, defineToolCases, toolCase, type ToolCase } from "../cases.js";
import { makeSandbox, runSpec } from "../helpers.js";

/**
 *
 */
/** @returns A fresh fixture context. */
const setup: () => Promise<CaseContext> = async () : Promise<CaseContext> => makeSandbox("fs-batch1-cov-");

const FIXTURES: {
  readonly one: (name: string, content: string | Buffer) => (context: CaseContext) => Promise<void>;
  readonly pair: (context: CaseContext) => Promise<void>;
  readonly archive: (context: CaseContext) => Promise<void>;
} = {
  one: (name: string, content: string | Buffer) : ((context: CaseContext) => Promise<void>) =>
    async ({ root }: CaseContext) : Promise<void> => fs.writeFile(path.join(root, name), content),
  pair: async ({ root }: CaseContext) : Promise<void> => {
    await fs.writeFile(path.join(root, "a"), "a\n");
    await fs.writeFile(path.join(root, "b"), "b\n");
  },
  archive: async (context: CaseContext) : Promise<void> => {
    await FIXTURES.one("seed", "x")(context);
    await runSpec(cpioTool, { archive: "a.cpio", input: "x", member: "m", mode: "create" }, context.sb);
  },
};

const SUITES: readonly (readonly [string, readonly ToolCase[]])[] = [
  ["path inputs for filters", [
    toolCase("reads files for tac, rev, nl, fold, shuf and strings: tac", tacTool, { paths: ["a"] }, { before: FIXTURES.one("a", "aa\nbb\n"), stdoutEquals: "bb\naa\n" }),
    toolCase("reads files for tac, rev, nl, fold, shuf and strings: rev", revTool, { paths: ["a"] }, { before: FIXTURES.one("a", "aa\nbb\n"), stdoutEquals: "aa\nbb\n" }),
    toolCase("reads files for tac, rev, nl, fold, shuf and strings: nl", nlTool, { paths: ["a"], width: 2 }, { before: FIXTURES.one("a", "aa\nbb\n"), stdoutContains: " 1\taa" }),
    toolCase("reads files for tac, rev, nl, fold, shuf and strings: fold", foldTool, { paths: ["a"], width: 1 }, { before: FIXTURES.one("a", "aa\nbb\n"), stdoutEquals: "a\na\nb\nb\n" }),
    toolCase("reads files for tac, rev, nl, fold, shuf and strings: shuf", shufTool, { paths: ["a"] }, { before: FIXTURES.one("a", "aa\nbb\n"), check: (result) => expect(result.result.stdout.toString().trim().split("\n").sort()).toEqual(["aa", "bb"]) }),
    toolCase("reads files for tac, rev, nl, fold, shuf and strings: strings", stringsTool, { paths: ["bin"] }, { before: FIXTURES.one("bin", Buffer.from("hello\0world")), stdoutEquals: "hello\nworld\n" }),
    toolCase("encodes and decodes base64 files with the default wrap: encode", base64Tool, { paths: ["long"] }, { before: FIXTURES.one("long", "x".repeat(80)), check: (result) => expect(result.result.stdout.toString().split("\n").filter(Boolean)).toHaveLength(2) }),
    toolCase("encodes and decodes base64 files with the default wrap: decode", base64Tool, { paths: ["b64"], decode: true }, { before: FIXTURES.one("b64", "aGVsbG8="), stdoutEquals: "hello" }),
    toolCase("handles empty od output and default paste delimiters: od empty", odTool, { paths: ["empty"] }, { before: FIXTURES.one("empty", ""), stdoutEquals: "" }),
    toolCase("handles empty od output and default paste delimiters: paste columns", pasteTool, { paths: ["a", "b"] }, { before: FIXTURES.pair, stdoutEquals: "a\tb\n" }),
    toolCase("handles empty od output and default paste delimiters: paste serial", pasteTool, { paths: ["a", "b"], serial: true }, { before: FIXTURES.pair, stdoutEquals: "a\nb\n" }),
  ]],
  ["option and error branches", [
    toolCase("covers date styles, ps misses and chown non-directories: utc date", dateTool, { value: "@0", utc: true, format: "date" }, { stdoutContains: "1970" }),
    toolCase("covers date styles, ps misses and chown non-directories: local date", dateTool, { value: "@0", format: "date" }, { check: (result) => expect(result.result.stdout.toString().length).toBeGreaterThan(0) }),
    toolCase("covers date styles, ps misses and chown non-directories: ps miss", psTool, { command: "definitely-not-running-xyz" }, { metadata: { processes: 0 } }),
    toolCase("covers date styles, ps misses and chown non-directories: chown recursive", chownTool, { paths: ["file"], uid: process.getuid?.() ?? 0, recursive: true }, { before: FIXTURES.one("file", "x"), metadata: { changed: 1 } }),
    toolCase("covers mount, split and dd edge paths: mountpoint", mountpointTool, { paths: ["/"], quiet: true }, { exitCode: 0 }),
    toolCase("covers mount, split and dd edge paths: findmnt", findmntTool, { paths: ["/tmp"], noHeader: true }, { check: (result) => expect(result.result.metadata.mounts).toBeGreaterThanOrEqual(0) }),
    toolCase("covers mount, split and dd edge paths: split default prefix", splitTool, { input: "data", lines: 1 }, { before: FIXTURES.one("data", "a\nb\n"), metadata: { files: ["xaa", "xab"] } }),
    toolCase("covers mount, split and dd edge paths: split stdin", splitTool, { prefix: "p", lines: 1 }, { stdin: "1\n2\n", metadata: { chunks: 2 } }),
    toolCase("covers mount, split and dd edge paths: dd seek", ddTool, { input: "data", blockSize: 2, seek: 1, count: 1 }, { before: FIXTURES.one("data", "a\nb\n"), check: (result) => expect(result.result.stdout.subarray(0, 2)).toEqual(Buffer.alloc(2)) }),
    toolCase("covers mount, split and dd edge paths: dd past end", ddTool, { input: "data", blockSize: 4, skip: 10 }, { before: FIXTURES.one("data", "a\nb\n"), metadata: { bytes: 0 } }),
    toolCase("covers mount, split and dd edge paths: dd missing input", ddTool, { input: "missing" }, "not-found"),
    toolCase("covers default sync and verbose cpio extraction: sync", syncTool, {}, { before: FIXTURES.one("seed", "x"), metadata: { synced: 1 } }),
    toolCase("covers default sync and verbose cpio extraction: cpio verbose extract", cpioTool, { mode: "extract", archive: "a.cpio", directory: "out", verbose: true }, { before: FIXTURES.archive, stdoutEquals: "m\n" }),
  ]],
];

SUITES.forEach((suite) : void => defineToolCases(suite[0], setup, suite[1]));
