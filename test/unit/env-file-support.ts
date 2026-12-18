import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import {
  type EnvFileReader,
  type EnvFileSource,
  loadEnvFile,
  parseEnvFile,
} from "../../src/core/env-file.js";
import { expect, it } from "vitest";
import { runtimeCleanups, runtimeRoots } from "../setup-runtime.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { errorOf } from "../values.js";
import { NO_VALUE } from "../../src/core/absent.js";
/** A successful parse case: input text and its expected map. */
type OkCase = readonly [input: string, expected: Record<string, string>];
/** A failing parse case: input text, message pattern, and optional hidden text. */
type BadCase = readonly [input: string, pattern: RegExp, hidden?: string];
/** Parser assertions for one test case. */
interface ParserExpectation {
  errors?: readonly BadCase[];
  maps?: readonly OkCase[];
}
/** A named test body, synchronous or asynchronous. */
export type TestRow = readonly [name: string, run: () => void | Promise<void>];
/**
 * Creates a tracked temporary directory.
 *
 * @returns The temporary directory path.
 */
export const makeDir = async function makeDir(): Promise<string> {
  const dir: string = await fs.mkdtemp(path.join(os.tmpdir(), "fs-env-file-"));
  runtimeRoots().push(dir);
  return dir;
};
/**
 * Builds an env-file source descriptor.
 *
 * @param file - File path.
 * @param index - Original option index.
 * @returns The source descriptor.
 */
export const source = function source(file: string, index: number): EnvFileSource {
  return { index, path: file };
};
/**
 * Creates a reader that yields at most a fixed number of bytes per call.
 *
 * @param data - File content.
 * @param chunkSize - Maximum bytes per read.
 * @returns The fake file reader.
 */
export const fakeReader = function fakeReader(data: DeepReadonly<Buffer>, chunkSize: number = data.length): EnvFileReader {
  return {
    async read(buffer: DeepReadonly<Buffer>, offset: number, length: number, position: number) : Promise<{ bytesRead: number }> { await Promise.resolve();
      const end: number = Math.min(position + Math.min(length, chunkSize), data.length);
      const chunk: Buffer = data.subarray(position, end);
      chunk.copy(buffer, offset);
      return { bytesRead: chunk.length };
    },
  };
};
/**
 * Runs an action and returns the message of the error it throws.
 *
 * @param action - Throwable action.
 * @returns The thrown error message.
 */
const messageOf = function messageOf(action: () => unknown): string {
  try {
    action();
  } catch (error: unknown) {
    return errorOf(error).message;
  }
  throw new Error("expected the action to throw");
};
/**
 * Asserts the parser results described by one table row.
 *
 * @param expectation - Expected maps and errors.
 */
export const expectParser = function expectParser(expectation: DeepReadonly<ParserExpectation>): void {
  for (const [input, expected] of expectation.maps ?? []) {expect(parseEnvFile(input, "test.env")).toEqual(expected);}
  for (const [input, pattern, hidden] of expectation.errors ?? []) {
    const message: string = messageOf(() : Record<string, string> => parseEnvFile(input, "test.env"));
    expect(message).toMatch(pattern);
    if (hidden !== NO_VALUE) {expect(message).not.toContain(hidden);}
  }
};
/**
 * Asserts that each line is rejected as an invalid name without echoing it.
 *
 * @param lines - Invalid lines.
 */
export const expectInvalidNames = function expectInvalidNames(lines: readonly string[]): void {
  for (const line of lines) {
    const message: string = messageOf(() : Record<string, string> => parseEnvFile(line, "test.env"));
    expect(message).toMatch(/line 1: invalid environment variable name\./u);
    expect(message).not.toContain("BAD");
    expect(message).not.toContain("1BAD");
  }
};
/**
 * Writes tracked temporary files and returns their paths in order.
 *
 * @param entries - File name, content, and optional mode entries.
 * @returns The temporary file paths.
 */
export const tempFiles = async function tempFiles(entries: DeepReadonly<readonly (readonly [string, string | Buffer, number?])[]>): Promise<string[]> {
  const dir: string = await makeDir();
  const files: string[] = entries.map(([name]): string => path.join(dir, name));
  await Promise.all(entries.map(async ([name, content, mode]): Promise<void> => await fs.writeFile(path.join(dir, name), content, { mode })));
  return files;
};
/**
 * Creates a symlink fixture and returns its path.
 *
 * @param kind - Target, dangling, or loop link.
 * @param linkName - Symlink name.
 * @param content - Target file content.
 * @returns The symlink path.
 */
export const symlinkFixture = async function symlinkFixture(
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
    if (kind === "target") {await fs.writeFile(target, content);}
    await fs.symlink(target, link);
  }
  return link;
};
/**
 * Creates a socket file and registers its server cleanup.
 *
 * @returns The socket path.
 */
export const socketFile = async function socketFile(): Promise<string> {
  const file: string = path.join(await makeDir(), "env.sock");
  const server: net.Server = net.createServer();
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
    server.once("error", reject);
    server.listen(file, resolve);
  });
  runtimeCleanups().push(async (): Promise<void> => await new Promise<void>((resolve: () => void) : void => {
    server.close(() : void => resolve());
  }));
  return file;
};
/**
 * Asserts that loading a file fails with a stable error code.
 *
 * @param file - Env file path.
 * @param code - Expected error code.
 */
export const expectLoadError = async function expectLoadError(file: string, code: string): Promise<void> {
  await expect(loadEnvFile(file, "label")).rejects.toMatchObject({ code });
};
/**
 * Runs an async action and returns the thrown error, if any.
 *
 * @param action - Async action.
 * @returns The thrown error or absent.
 */
export const capture = async function capture(action: () => Promise<unknown>): Promise<Error | undefined> {
  try {
    await action();
  } catch (error: unknown) {
    return errorOf(error);
  }
  return NO_VALUE;
};
/**
 * Asserts that a merge failure names only the first configured file.
 *
 * @param message - Error message.
 */
export const expectFirstFileError = function expectFirstFileError(message: string): void {
  expect(message).toContain('commandEnvFiles[0] ("');
  expect(message).toContain("first.env");
  expect(message).not.toContain("second.env");
};
/**
 * Registers named test rows in the current suite.
 *
 * @param rows - Named test rows.
 */
export const register = function register(rows: readonly TestRow[]): void {
  for (const [name, run] of rows) {it(name, run);}
};
