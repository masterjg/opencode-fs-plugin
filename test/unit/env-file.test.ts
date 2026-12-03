import { describe, expect, it } from "vitest";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import {
  MAX_ENV_FILE_BYTES,
  loadEnvFile,
  loadEnvFiles,
  parseEnvFile,
  readEnvFileBytes,
  type EnvFileReader,
  type EnvFileSource,
} from "../../src/core/env-file.js";

/** A successful parse case: input text and its expected map. */
type OkCase = readonly [input: string, expected: Record<string, string>];

/** A failing parse case: input text, message pattern, and optional hidden text. */
type BadCase = readonly [input: string, pattern: RegExp, hidden?: string];

/** Parser assertions for one test case. */
interface ParserExpectation {
  maps?: readonly OkCase[];
  errors?: readonly BadCase[];
}

/** A named test body, synchronous or asynchronous. */
type TestRow = readonly [name: string, run: () => void | Promise<void>];

/**
 * Creates a tracked temporary directory.
 *
 * @returns
 */
async function makeDir(): Promise<string> {
  const dir: string = await fs.mkdtemp(path.join(os.tmpdir(), "fs-env-file-"));
  runtimeRoots().push(dir);
  return dir;
}

/**
 * Builds an env-file source descriptor.
 *
 * @param file -
 * @param index -
 * @returns
 */
function source(file: string, index: number): EnvFileSource {
  return { path: file, index };
}

/** A reader that yields at most `chunkSize` bytes per call.
 *
 * @param data -
 * @param chunkSize -
 * @returns
 */
function fakeReader(data: Buffer, chunkSize: number = data.length): EnvFileReader {
  return {
    async read(buffer: Buffer<ArrayBufferLike>, offset: number, length: number, position: number) : Promise<{ bytesRead: number; }> {
      const end: number = Math.min(position + Math.min(length, chunkSize), data.length);
      const chunk: Buffer<ArrayBufferLike> = data.subarray(position, end);
      chunk.copy(buffer, offset);
      return { bytesRead: chunk.length };
    },
  };
}

/**
 * Runs an action and returns the message of the error it throws.
 *
 * @param action -
 * @returns
 */
function messageOf(action: () => unknown): string {
  try {
    action();
  } catch (error: unknown) {
    return (error as Error).message;
  }
  throw new Error("expected the action to throw");
}

/**
 * Asserts the parser results described by one table row.
 *
 * @param expectation -
 * @returns
 */
function expectParser(expectation: ParserExpectation): void {
  for (const [input, expected] of expectation.maps ?? []) expect(parseEnvFile(input, "test.env")).toEqual(expected);
  for (const [input, pattern, hidden] of expectation.errors ?? []) {
    const message: string = messageOf(() : Record<string, string> => parseEnvFile(input, "test.env"));
    expect(message).toMatch(pattern);
    if (hidden !== undefined) expect(message).not.toContain(hidden);
  }
}

/**
 * Asserts that each line is rejected as an invalid name without echoing it.
 *
 * @param lines -
 * @returns
 */
function expectInvalidNames(lines: readonly string[]): void {
  for (const line of lines) {
    const message: string = messageOf(() : Record<string, string> => parseEnvFile(line, "test.env"));
    expect(message).toMatch(/line 1: invalid environment variable name\./);
    expect(message).not.toContain("BAD");
    expect(message).not.toContain("1BAD");
  }
}

/**
 * Writes tracked temporary files and returns their paths in order.
 *
 * @param entries -
 * @returns
 */
async function tempFiles<T extends readonly (readonly [string, string | Buffer, number?])[]>(entries: readonly [...T]): Promise<{ [K in keyof T]: string }> {
  const dir: string = await makeDir();
  const files: string[] = [];
  for (const [name, content, mode] of entries) {
    const file: string = path.join(dir, name);
    await fs.writeFile(file, content, { mode });
    files.push(file);
  }
  return files as { [K in keyof T]: string };
}

/**
 * Creates a symlink fixture and returns its path.
 *
 * @param kind -
 * @param linkName -
 * @param content -
 * @returns
 */
async function symlinkFixture(
  kind: "target" | "dangling" | "loop",
  linkName: string,
  content: string = "",
): Promise<string> {
  const dir: string = await makeDir();
  const link: string = path.join(dir, linkName);
  if (kind === "loop") {
    const peer: string = path.join(dir, "b.env");
    await fs.symlink(peer, link);
    await fs.symlink(link, peer);
  } else {
    const target: string = path.join(dir, kind === "target" ? "real.env" : "absent.env");
    if (kind === "target") await fs.writeFile(target, content);
    await fs.symlink(target, link);
  }
  return link;
}

/**
 * Creates a socket file and registers its server cleanup.
 *
 * @returns
 */
async function socketFile(): Promise<string> {
  const file: string = path.join(await makeDir(), "env.sock");
  const server: net.Server = net.createServer();
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
    server.once("error", reject);
    server.listen(file, resolve);
  });
  runtimeCleanups().push((): Promise<void> => new Promise<void>((resolve: () => void) : void => {
    server.close(() : void => resolve());
  }));
  return file;
}

/**
 * Asserts that loading a file fails with a stable error code.
 * Covers not-found, not-file, access, invalid, and interrupted codes.
 *
 * @param file -
 * @param code -
 * @returns
 */
function expectLoadError(file: string, code: string): Promise<void> {
  return expect(loadEnvFile(file, "label")).rejects.toMatchObject({ code });
}

/**
 * Runs an async action and returns the thrown error, if any.
 *
 * @param action -
 * @returns
 */
async function capture(action: () => Promise<unknown>): Promise<Error | undefined> {
  try {
    await action();
  } catch (error: unknown) {
    return error as Error;
  }
  return undefined;
}

/**
 * Asserts that a merge failure names only the first configured file.
 *
 * @param message -
 * @returns
 */
function expectFirstFileError(message: string): void {
  expect(message).toContain('commandEnvFiles[0] ("');
  expect(message).toContain("first.env");
  expect(message).not.toContain("second.env");
}

/**
 * Registers named test rows in the current suite.
 *
 * @param rows -
 * @returns
 */
function register(rows: readonly TestRow[]): void {
  for (const [name, run] of rows) it(name, run);
}

const GROUPS: Record<string, readonly TestRow[]> = {
  "env file parser": [
  ["accepts an empty file, blank lines, and comments", () : void => expectParser({ maps: [["", {}], ["\n   \n\t\n# comment\n   # indented\n", {}]] })],
  ["accepts LF and CRLF line endings", () : void => expectParser({ maps: [["A=one\r\nB=two\r\nC=three\n", { A: "one", B: "two", C: "three" }]] })],
  ["accepts an export prefix as plain text", () : void => expectParser({ maps: [["export A=one\nexport   B=two\nexported=three\n", { A: "one", B: "two", exported: "three" }]] })],
  ["rejects export without a key and value", () : void => expectParser({ errors: [["export", /test\.env: line 1: expected KEY=VALUE after export\./], ["export # comment", /expected KEY=VALUE after export/]] })],
  ["trims whitespace around the key and unquoted value", () : void => expectParser({ maps: [["  A  =   one  \nB\t=\ttwo\t\n", { A: "one", B: "two" }]] })],
  ["accepts empty values in every form", () : void => expectParser({ maps: [["A=\nB=''\nC=\"\"\nD= # comment\n", { A: "", B: "", C: "", D: "" }]] })],
  ["keeps a literal hash without preceding whitespace and cuts a comment after it", () : void => expectParser({ maps: [["A=one # comment\nB=two#literal\nC=#comment\nD= x y \n", { A: "one", B: "two#literal", C: "", D: "x y" }]] })],
  ["treats single-quoted values literally and allows a trailing comment", () : void => expectParser({ maps: [["A='one # two $HOME \\n'\nB='x' # comment\n", { A: "one # two $HOME \\n", B: "x" }]] })],
  ["decodes only the documented double-quote escapes and expands nothing", () : void => expectParser({ maps: [[String.raw`A="line\nnext\t\rcr\"q\"\\$HOME # literal"` + "\n", { A: 'line\nnext\t\rcr"q"\\$HOME # literal' }]] })],
  ["keeps equals signs inside a value", () : void => expectParser({ maps: [["A=a=b=c\n", { A: "a=b=c" }]] })],
  ["lets a later duplicate key win", () : void => expectParser({ maps: [["A=first\nA=second\n", { A: "second" }]] })],
  ["rejects a line without equals", () : void => expectParser({ errors: [["A=one\nBROKEN\n", /test\.env: line 2: expected KEY=VALUE\./]] })],
  ["rejects invalid names without echoing the line", () : void => expectInvalidNames(["=x", "1BAD=x", "BAD-NAME=x", "A.B=x", "BAD NAME=x"])],
  ["rejects unterminated and malformed quoted values", () : void => expectParser({ errors: [["A='x", /unterminated single-quoted value/], ['A="x', /unterminated double-quoted value/], ["A='x' y", /unexpected characters after a quoted value/], ['A="x" y', /unexpected characters after a quoted value/]] })],
  ["rejects unsupported escapes without echoing them", () : void => expectParser({ errors: [['A="\\q7secret"', /unsupported escape sequence/, "q7secret"], ['A="x\\', /unsupported escape sequence/]] })],
  ["rejects NUL bytes without echoing the value", () : void => expectParser({ errors: [["A=s3cret\0rest", /line 1: A must not contain NUL bytes\./, "s3cret"]] })],
  ["refuses PATH and TMPDIR through the shared environment validator", () : void => expectParser({ errors: [["PATH=/tmp/bin\n", /cannot set PATH/], ["TMPDIR=/tmp\n", /cannot set TMPDIR/]] })],
  ],
  "bounded env file read": [
  ["accepts exactly the cap, reads in chunks, and stops at EOF", async () : Promise<void> => { expect((await readEnvFileBytes(fakeReader(Buffer.alloc(MAX_ENV_FILE_BYTES, 0x41), 8192), MAX_ENV_FILE_BYTES, "label")).length).toBe(MAX_ENV_FILE_BYTES); expect((await readEnvFileBytes(fakeReader(Buffer.alloc(0)), MAX_ENV_FILE_BYTES, "label")).length).toBe(0); }],
  ["rejects a reader that yields one byte over the cap", async () : Promise<void> => { const data: Buffer<ArrayBuffer> = Buffer.alloc(MAX_ENV_FILE_BYTES + 1, 0x41); const invalid: Error | undefined = await capture(() : Promise<Buffer<ArrayBufferLike>> => readEnvFileBytes(fakeReader(data, 8192), MAX_ENV_FILE_BYTES, "label")); const oversized: Error | undefined = await capture(() : Promise<Buffer<ArrayBufferLike>> => readEnvFileBytes(fakeReader(data, 8192), MAX_ENV_FILE_BYTES, "label")); expect(invalid).toMatchObject({ code: "invalid" }); expect(oversized?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`); }],
  ],
  "env file loading": [
  ["reads a regular file and strips a BOM", async () : Promise<void> => { const [file] = await tempFiles([[".env", "\uFEFFA=one\r\nB=two\r\n"]]); expect(await loadEnvFile(file, "label")).toEqual({ A: "one", B: "two" }); }],
  ["follows a configuration symlink at its real target", async () : Promise<void> => { expect(await loadEnvFile(await symlinkFixture("target", ".env", "A=linked\n"), "label")).toEqual({ A: "linked" }); }],
  ["reports a missing file and a dangling symlink as not found", async () : Promise<void> => { const dir: string = await makeDir(); await expectLoadError(path.join(dir, "missing.env"), "not-found"); await expectLoadError(await symlinkFixture("dangling", "dangling.env"), "not-found"); }],
  ["reports a symlink loop as an access failure", async () : Promise<void> => { await expectLoadError(await symlinkFixture("loop", "a.env"), "access"); }],
  ["refuses directories and devices instead of hanging", async () : Promise<void> => { await expectLoadError(await makeDir(), "not-file"); await expectLoadError("/dev/null", "not-file"); }],
  ["refuses a socket file without hanging", async () : Promise<void> => { await expectLoadError(await socketFile(), "access"); }],
  ["reports an unreadable file as an access failure", async () : Promise<void> => { if (process.getuid?.() === 0) return; const [file] = await tempFiles([[".env", "A=one\n", 0o000]]); await expectLoadError(file, "access"); }],
  ["accepts a file exactly at the cap and rejects one byte over", async () : Promise<void> => { const [exact, over] = await tempFiles([["exact.env", `A=${"x".repeat(MAX_ENV_FILE_BYTES - 2)}`], ["over.env", `A=${"x".repeat(MAX_ENV_FILE_BYTES - 1)}`]]); expect((await loadEnvFile(exact, "label")).A).toHaveLength(MAX_ENV_FILE_BYTES - 2); const error: Error | undefined = await capture(() : Promise<Record<string, string>> => loadEnvFile(over, "label")); expect(error?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`); }],
  ["rejects invalid UTF-8", async () : Promise<void> => { const [file] = await tempFiles([["binary.env", Buffer.from([0x41, 0x3d, 0xff, 0xfe, 0x0a])]]); await expectLoadError(file, "invalid"); }],
  ["keeps the label and line in a parse error", async () : Promise<void> => { const [file] = await tempFiles([[".env", "A=one\nBROKEN\n"]]); const error: Error | undefined = await capture(() : Promise<Record<string, string>> => loadEnvFile(file, "custom-label")); expect(error?.message).toMatch(/custom-label: line 2: expected KEY=VALUE/); }],
  ],
  "env file merge": [
  ["returns no entries for no files", async () : Promise<void> => { expect(await loadEnvFiles([], 4)).toEqual({}); }],
  ["merges files in configured order with later files winning", async () : Promise<void> => { const [first, second] = await tempFiles([["first.env", "A=one\nB=first\nKEEP=yes\n"], ["second.env", "B=second\nC=three\n"]]); expect(await loadEnvFiles([source(first, 0), source(second, 1)], 2)).toEqual({ A: "one", B: "second", C: "three", KEEP: "yes" }); }],
  ["reports the first configured file's error", async () : Promise<void> => { const dir: string = await makeDir(); const error: Error | undefined = await capture(() : Promise<Record<string, string>> => loadEnvFiles([source(path.join(dir, "first.env"), 0), source(path.join(dir, "second.env"), 1)], 2)); expectFirstFileError(error?.message ?? ""); }],
  ["keeps an original configured index in the error label", async () : Promise<void> => { const dir: string = await makeDir(); await expect(loadEnvFiles([source(path.join(dir, "missing.env"), 2)], 2)).rejects.toThrow(/^commandEnvFiles\[2\] \(/); }],
  ["stops on an already aborted signal", async () : Promise<void> => { const [file] = await tempFiles([[".env", "A=one\n"]]); await expect(loadEnvFiles([source(file, 0)], 4, AbortSignal.abort())).rejects.toMatchObject({ code: "interrupted" }); }],
  ],
};

for (const [group, rows] of Object.entries(GROUPS)) describe(group, () : void => register(rows));
