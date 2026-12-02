import { aroundEach, describe, expect, it, vi } from "vitest";
import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { resolveCommandPaths } from "../../src/tools/command.js";
import { cpTool } from "../../src/tools/cp.js";
import { curlTool } from "../../src/tools/curl.js";
import { dfTool } from "../../src/tools/df.js";
import { findTool } from "../../src/tools/find.js";
import { findmntTool } from "../../src/tools/findmnt.js";
import { grepTool } from "../../src/tools/grep.js";
import { gunzipTool, gzipTool } from "../../src/tools/gzip.js";
import { idTool } from "../../src/tools/id.js";
import { lnTool } from "../../src/tools/ln.js";
import { lsTool } from "../../src/tools/ls.js";
import { mkdirTool } from "../../src/tools/mkdir.js";
import { mktempTool } from "../../src/tools/mktemp.js";
import { mountpointTool } from "../../src/tools/mountpoint.js";
import { mvTool } from "../../src/tools/mv.js";
import { pasteTool } from "../../src/tools/paste.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { readlinkTool } from "../../src/tools/readlink.js";
import { rmTool } from "../../src/tools/rm.js";
import { rmdirTool } from "../../src/tools/rmdir.js";
import { sedTool } from "../../src/tools/sed.js";
import { statTool } from "../../src/tools/stat.js";
import { syncTool } from "../../src/tools/sync.js";
import { tailTool } from "../../src/tools/tail.js";
import { tarTool } from "../../src/tools/tar.js";
import { teeTool } from "../../src/tools/tee.js";
import { touchTool } from "../../src/tools/touch.js";
import { trashTool } from "../../src/tools/trash.js";
import { truncateTool } from "../../src/tools/truncate.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import { defineToolCases, toolCase, type AnySpec, type CaseContext, type CaseExpectation, type ToolCase } from "../cases.js";
import { makeRoot, pathExists, runSpec, type RunSpecResult } from "../helpers.js";

/** One injected result for a mocked `node:fs/promises` call. */
interface Fault {
  readonly op: string;
  readonly code?: string;
  readonly path?: string;
  readonly value?: unknown;
  /** Number of matching calls to let through before the fault fires. */
  skip?: number;
}

type FsModule = typeof fs;
type FsFunction = (...args: readonly unknown[]) => unknown;

/**
 * Creates an Error carrying a Node errno code.
 *
 * @param code -
 * @returns
 */
function errnoError(code: string): Error {
  const error: Error & { code?: string } = new Error(code);
  error.code = code;
  return error;
}

/**
 * Removes and returns the next pending fault that matches one call.
 *
 * @param op -
 * @param args -
 * @returns
 */
function takeFault(op: string, args: readonly unknown[]): Fault | undefined {
  const faults: Fault[] | undefined = (getRuntime() as Partial<FaultRuntime>).faults;
  if (faults === undefined) return undefined;
  const index: number = faults.findIndex((fault: Fault) : boolean => fault.op === op && (fault.path === undefined || matchesArg(fault.path, args)));
  if (index < 0) return undefined;
  const fault: Fault = faults[index] as Fault;
  if ((fault.skip ?? 0) > 0) {
    fault.skip = (fault.skip ?? 0) - 1;
    return undefined;
  }
  faults.splice(index, 1);
  return fault;
}

/**
 * Queues one fault for the current test runtime.
 *
 * @param fault -
 */
function addFault(fault: Fault): void {
  (getRuntime() as FaultRuntime).faults.push(fault);
}

/**
 * Reports whether any call argument mentions the fault's path fragment.
 *
 * @param fragment -
 * @param args -
 * @returns
 */
function matchesArg(fragment: string, args: readonly unknown[]): boolean {
  return args.some((arg: unknown) : boolean => String(arg).includes(fragment));
}

/**
 * Wraps one module function so an injected fault runs before the real call.
 *
 * @param op -
 * @param original -
 * @returns
 */
function withFault(op: string, original: FsFunction): FsFunction {
  return (...args: readonly unknown[]) : unknown => {
    const fault: Fault | undefined = takeFault(op, args);
    if (fault === undefined) return Reflect.apply(
      original,
      undefined,
      [...args],
    );
    if (fault.code === undefined) return Promise.resolve(fault.value);
    return Promise.reject(errnoError(fault.code));
  };
}

vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<FsModule> => {
  const actual: FsModule = await importOriginal<FsModule>();
  return new Proxy(actual, {
    get(target: FsModule, property: string | symbol) : unknown {
      const value: unknown = Reflect.get(target, property);
      if (typeof property !== "string" || typeof value !== "function") return value;
      return withFault(property, value as FsFunction);
    },
  });
});

/** A response body that can be cancelled and iterated. */
interface StubBody extends AsyncIterable<Uint8Array> {
  cancel: () => Promise<void>;
}

/** The subset of a `Response` that curl reads. */
interface StubResponse {
  status: number;
  statusText: string;
  ok: boolean;
  headers: Headers;
  body: AsyncIterable<Uint8Array> | null;
}

interface FaultRuntime extends Runtime {
  faults: Fault[];
  fetchResponses: StubResponse[];
  roots: string[];
}

/**
 * Builds an iterable body that yields the given buffers.
 *
 * @param chunks -
 * @returns
 */
function bodyOf(chunks: readonly Buffer[]): AsyncIterable<Uint8Array> {
  const iterable: AsyncIterable<Uint8Array> = {
    async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
      for (const chunk of chunks) yield chunk;
    },
  };
  return iterable;
}

/**
 * Builds a body whose `cancel` rejects, exercising the ignored cleanup.
 *
 * @param chunks -
 * @returns
 */
function cancelableBody(chunks: readonly Buffer[]): StubBody {
  return {
    ...bodyOf(chunks),
    cancel: async () : Promise<void> => {
      throw new Error("cancel failed");
    },
  };
}

/**
 * Queues one stubbed fetch response.
 *
 * @param status -
 * @param headers -
 * @param body -
 * @returns
 */
function queueResponse(status: number, headers: Headers, body: AsyncIterable<Uint8Array> | null): void {
  (getRuntime() as FaultRuntime).fetchResponses.push({
    status,
    statusText: status === 200 ? "OK" : "Found",
    ok: status >= 200 && status < 300,
    headers,
    body,
  });
}

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  const runtime: FaultRuntime = {
    fs,
    env: { ...process.env },
    fetch: async () : Promise<Response> => {
      const next: StubResponse | undefined = runtime.fetchResponses.shift();
      if (next === undefined) throw new Error("unexpected fetch");
      return next as unknown as Response;
    },
    now: (): number => Date.now(),
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    clearTimeout: (handle: NodeJS.Timeout | undefined): void => {
      globalThis.clearTimeout(handle);
    },
    randomBytes: (size: number): Buffer => Buffer.alloc(size),
    tmpdir: (): string => os.tmpdir(),
    homedir: (): string => os.homedir(),
    umask: (): number => 0o022,
    faults: [],
    fetchResponses: [],
    roots: [],
  };
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await Promise.all(runtime.roots.map((root: string) : Promise<void> => fs.rm(root, { recursive: true, force: true })));
  }
});

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot("fs-tool-fault-");
  (getRuntime() as FaultRuntime).roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

/**
 * Registers one fixture-backed test with a fresh sandbox.
 *
 * @param name - Test name.
 * @param body - Test body receiving the fixture context.
 */
function scenario(name: string, body: (context: CaseContext) => Promise<void>): void {
  it(name, async () : Promise<void> => {
    await body(await setup());
  });
}

/**
 * Builds a case row that runs one preparation step before the tool call.
 *
 * @param name - Test name.
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param expectation - Success assertions or an expected error code.
 * @param prepare - Fixture and fault setup.
 * @returns The case row.
 */
function preparedRow(
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: CaseExpectation | string,
  prepare: (context: CaseContext) => Promise<void> | void,
): ToolCase {
  return toolCase(name, spec, input, {
    ...(typeof expectation === "string" ? { error: expectation } : expectation),
    before: prepare,
  });
}

/**
 * Writes one fixture file and returns its absolute path.
 *
 * @param root - Fixture root.
 * @param name - Relative file name.
 * @param content - File content.
 * @returns Absolute path of the written file.
 */
async function put(root: string, name: string, content: string | Buffer = "x"): Promise<string> {
  const target: string = path.join(root, name);
  await fs.writeFile(target, content);
  return target;
}

/**
 * Builds a statfs result whose free counters mirror the totals.
 *
 * @param type - Filesystem magic.
 * @param blocks - Total blocks.
 * @param files - Total inodes.
 * @returns The statfs-shaped value.
 */
function statfsValue(type: number, blocks: number, files: number): { type: number; bsize: number; blocks: number; bfree: number; bavail: number; files: number; ffree: number } {
  return {
    type,
    bsize: 4096,
    blocks,
    bfree: blocks,
    bavail: blocks,
    files,
    ffree: files,
  };
}

/**
 * Asserts that one run rejects with a stable error code.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param sb - Fixture sandbox.
 * @param code - Expected error code.
 */
async function expectFailure(spec: AnySpec, input: unknown, sb: Sandbox, code: string = "access"): Promise<void> {
  await expect(runSpec(spec, input, sb)).rejects.toMatchObject({ code });
}

/**
 * Queues one fault and asserts the mapped error code.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param sb - Fixture sandbox.
 * @param fault - Fault to inject.
 * @param code - Expected error code.
 */
async function expectFault(spec: AnySpec, input: unknown, sb: Sandbox, fault: Fault, code: string = "access"): Promise<void> {
  addFault(fault);
  await expectFailure(spec, input, sb, code);
}

/**
 * Queues one fault and returns the successful run.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param sb - Fixture sandbox.
 * @param fault - Fault to inject.
 * @returns The tool run result.
 */
async function runWithFault(spec: AnySpec, input: unknown, sb: Sandbox, fault: Fault): Promise<RunSpecResult<unknown>> {
  addFault(fault);
  return runSpec(spec, input, sb);
}

defineToolCases("injected tool faults", setup, [
  preparedRow("maps a destination lstat failure while planning a copy", cpTool, { sources: ["source.txt"], destination: "missing.txt" }, "access", async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "source.txt");
    addFault({ op: "lstat", path: path.join(root, "missing.txt"), code: "EACCES", skip: 1 });
  }),
  toolCase("cancels a redirect body and buffers a Buffer chunk", curlTool, { url: "http://example.invalid/start" }, {
    before: (): void => {
      queueResponse(302, new Headers({ location: "http://example.invalid/next" }), cancelableBody([Buffer.from("x")]));
      queueResponse(200, new Headers(), bodyOf([Buffer.from("done")]));
    },
    stdoutEquals: "done",
    metadata: { status: 200 },
  }),
  preparedRow("maps a destination lstat failure while checking inodes", cpTool, { sources: ["source.txt"], destination: "target.txt" }, "access", async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "source.txt", "source");
    await put(root, "target.txt", "target");
    addFault({ op: "lstat", path: path.join(root, "target.txt"), code: "EACCES", skip: 3 });
  }),
  preparedRow("renders an unknown filesystem type by its numeric magic", findTool, { paths: ["."], fstype: "0x1234" }, { metadata: { found: 1 } }, async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "a", "a");
    addFault({ op: "statfs", path: root, value: statfsValue(0x1234, 1, 1) });
  }),
  toolCase("maps a statfs failure to an access error", dfTool, { paths: ["."] }, {
    before: ({ root }: CaseContext): void => { addFault({ op: "statfs", path: root, code: "EACCES" }); },
    error: "access",
  }),
  preparedRow("treats an unreadable symlink target as empty for -lname", findTool, { paths: ["."], lname: "target" }, { metadata: { found: 0 } }, async ({ root }: CaseContext) : Promise<void> => {
    await fs.symlink("target", path.join(root, "link"));
    addFault({ op: "readlink", path: path.join(root, "link"), code: "EACCES" });
  }),
  toolCase("treats an unreadable symlink target as empty for -printf %l", findTool, { paths: ["."], printf: "%l\n" }, {
    before: async ({ root }: CaseContext): Promise<void> => {
      await fs.symlink("target", path.join(root, "link"));
      addFault({ op: "readlink", path: path.join(root, "link"), code: "EACCES" });
    },
    stdoutEquals: "\n",
  }),
]);

defineToolCases("tool branch coverage", setup, [
  preparedRow("walks grep trees including directory entries", grepTool, { pattern: "needle", paths: ["."], recursive: true }, { exitCode: 0, stdoutContains: "b.txt:needle" }, async ({ root }: CaseContext) : Promise<void> => {
    await fs.mkdir(path.join(root, "sub"));
    await put(root, "a.txt", "needle\n");
    await put(root, path.join("sub", "b.txt"), "needle\n");
  }),
  toolCase("reports a binary grep file that does not match", grepTool, { pattern: "zzz", paths: ["bin.dat"] }, {
    before: async ({ root }: CaseContext): Promise<void> => { await put(root, "bin.dat", Buffer.from([0x61, 0x00, 0x62])); },
    exitCode: 1,
    stdoutEquals: "",
  }),
  preparedRow("prints each grep context row once across overlapping windows", grepTool, { pattern: "one|two", paths: ["rows.txt"], context: 1 }, { stdoutEquals: "one\ntwo\nthree\n" }, async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "rows.txt", "one\ntwo\nthree\nfour\n");
  }),
  toolCase("maps a corrupt gunzip stdin", gunzipTool, {}, { stdin: "not gzip", error: "io" }),
  preparedRow("prefixes grep match-only output with file names and line numbers", grepTool, { pattern: "foo", paths: ["a.txt", "b.txt"], onlyMatching: true, lineNumbers: true }, { stdoutEquals: "a.txt:1:foo\nb.txt:1:foo\n" }, async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "a.txt", "foo bar\n");
    await put(root, "b.txt", "foo baz\n");
  }),
  toolCase("reads a paste file without a trailing newline", pasteTool, { paths: ["raw.txt"] }, {
    before: async ({ root }: CaseContext): Promise<void> => { await put(root, "raw.txt", "a\nb"); },
    stdoutEquals: "a\nb\n",
  }),
  preparedRow("prefixes grep counts with file names", grepTool, { pattern: "hit", paths: ["a.txt", "b.txt"], count: true }, { stdoutEquals: "a.txt:2\nb.txt:0\n" }, async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "a.txt", "hit\nhit\n");
    await put(root, "b.txt", "miss\n");
  }),
  toolCase("maps a failing parent removal after rmdir -p", rmdirTool, { paths: ["outer/inner"], parents: true }, {
    before: async ({ root }: CaseContext): Promise<void> => {
      await fs.mkdir(path.join(root, "outer", "inner"), { recursive: true });
      addFault({ op: "rmdir", path: "outer", code: "EACCES", skip: 1 });
    },
    error: "access",
  }),
  preparedRow("lists recursive subdirectories by their requested path", lsTool, { paths: ["tree"], recursive: true }, { stdoutContains: "tree/sub:" }, async ({ root }: CaseContext) : Promise<void> => {
    await fs.mkdir(path.join(root, "tree", "sub"), { recursive: true });
    await put(root, path.join("tree", "sub", "leaf"));
  }),
  toolCase("reports a source pipe stage that starts without input bytes", pipeTool, { stages: [{ tool: "tee", args: { content: "x" } }] }, {
    stdoutEquals: "x",
    check: (result: RunSpecResult<never>): void => {
      const stages: { bytesIn: number }[] | undefined = result.result.metadata?.stages as { bytesIn: number }[] | undefined;
      expect(stages?.[0]?.bytesIn).toBe(0);
    },
  }),
]);

defineToolCases("s-z tool fault coverage", setup, [
  preparedRow("maps a sync open failure", syncTool, { paths: ["sync.txt"] }, "access", async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "sync.txt");
    addFault({ op: "open", path: "sync.txt", code: "EACCES" });
  }),
  toolCase("falls back to the root mount when mountinfo is unreadable", statTool, { paths: ["mount.txt"], format: "%m" }, {
    before: async ({ root }: CaseContext): Promise<void> => {
      await put(root, "mount.txt");
      addFault({ op: "readFile", path: "/proc/self/mountinfo", code: "EACCES" });
    },
    stdoutEquals: "/",
  }),
  preparedRow("maps a statfs failure to an access error", statTool, { paths: ["space.txt"], filesystem: true }, "access", async ({ root }: CaseContext) : Promise<void> => {
    await put(root, "space.txt");
    addFault({ op: "statfs", path: "space.txt", code: "EACCES" });
  }),
  toolCase("maps an unreadable zip archive", unzipTool, { archive: "broken.zip", mode: "list" }, {
    before: async ({ root }: CaseContext): Promise<void> => {
      await put(root, "broken.zip");
      addFault({ op: "readFile", path: "broken.zip", code: "EACCES" });
    },
    error: "access",
  }),
  preparedRow("maps a mountinfo read failure", findmntTool, {}, "io", (): void => {
    addFault({ op: "readFile", path: "/proc/self/mountinfo", code: "EIO" });
  }),
]);

describe("injected tool faults", () : void => {
  scenario("maps a chmod failure and honors the silent flag", async ({ root, sb }: CaseContext) : Promise<void> => {
    const mode: string = path.join(root, "mode.txt");
    await fs.writeFile(mode, "x");
    await expectFault(chmodTool, { paths: ["mode.txt"], mode: "600" }, sb, { op: "chmod", path: mode, code: "EPERM" });
    const silent: RunSpecResult<unknown> = await runWithFault(chmodTool, { paths: ["mode.txt"], mode: "600", silent: true }, sb, { op: "chmod", path: mode, code: "EPERM" });
    expect(silent.result.metadata?.changed).toEqual(["mode.txt"]);
  });

  scenario("cleans up a partial download when close and removal fail", async ({ root, sb }: CaseContext) : Promise<void> => {
    queueResponse(200, new Headers(), bodyOf([Buffer.from("data")]));
    const handle: { write: () => Promise<never>; close: () => Promise<never> } = {
      write: async () : Promise<never> => {
        throw errnoError("EIO");
      },
      close: async () : Promise<never> => {
        throw errnoError("EIO");
      },
    };
    addFault({ op: "open", path: ".part", value: handle });
    addFault({ op: "rm", path: ".part", code: "EACCES" });
    await expectFailure(curlTool, { url: "http://example.invalid/file", output: "file.bin" }, sb, "io");
    expect(await fs.readdir(root)).toEqual([]);
  });

  scenario("maps a rename failure after the download handle is closed", async ({ root, sb }: CaseContext) : Promise<void> => {
    const target: string = "file.bin";
    queueResponse(200, new Headers(), bodyOf([Buffer.from("data")]));
    await expectFault(curlTool, { url: "http://example.invalid/file", output: target }, sb, { op: "rename", path: ".part", code: "EXDEV" }, "cross-device");
    expect(await fs.readdir(root)).toEqual([]);
  });

  scenario("reports zero inode and block usage without dividing by zero", async ({ root, sb }: CaseContext) : Promise<void> => {
    const stats: { type: number; bsize: number; blocks: number; bfree: number; bavail: number; files: number; ffree: number } = statfsValue(0xef53, 0, 0);
    const space: RunSpecResult<unknown> = await runWithFault(dfTool, { paths: ["."] }, sb, { op: "statfs", path: root, value: stats });
    expect(space.result.stdout.toString()).toContain("0%");
    const inodes: RunSpecResult<unknown> = await runWithFault(dfTool, { paths: ["."], inodes: true }, sb, { op: "statfs", path: root, value: stats });
    expect(inodes.result.stdout.toString()).toContain("0%");
  });

  scenario("falls back to numeric ids when the passwd and group tables are unreadable", async ({ root, sb }: CaseContext) : Promise<void> => {
    await fs.writeFile(path.join(root, "a"), "a");
    const user: RunSpecResult<unknown> = await runWithFault(findTool, { paths: ["."], user: "definitely-not-a-user" }, sb, { op: "readFile", path: "/etc/passwd", code: "EACCES" });
    expect(user.result.metadata?.found).toBe(0);
    const group: RunSpecResult<unknown> = await runWithFault(findTool, { paths: ["."], group: "definitely-not-a-group" }, sb, { op: "readFile", path: "/etc/group", code: "EACCES" });
    expect(group.result.metadata?.found).toBe(0);
  });

  scenario("maps a raw command path stat failure", async ({ root }: CaseContext) : Promise<void> => {
    addFault({ op: "stat", path: root, code: "EACCES" });
    await expect(resolveCommandPaths([root], root, 1)).rejects.toMatchObject({ code: "access" });
  });
});

describe("tool branch coverage", () : void => {
  scenario("maps grep resolve failures and the silent flag", async ({ sb }: CaseContext) : Promise<void> => {
    await expectFailure(grepTool, { pattern: "x", paths: ["missing.txt"] }, sb, "not-found");
    const silent: RunSpecResult<unknown> = await runSpec(grepTool, { pattern: "x", paths: ["missing.txt"], noMessages: true }, sb);
    expect(silent.result.exitCode).toBe(1);
    expect(silent.result.stdout.toString()).toBe("");
  });

  scenario("skips unreadable grep targets with and without the silent flag", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "a.txt", "hit\n");
    await put(root, "b.txt", "hit\n");
    const silent: RunSpecResult<unknown> = await runWithFault(grepTool, { pattern: "hit", paths: ["a.txt", "b.txt"], noMessages: true }, sb, { op: "readFile", path: "a.txt", code: "EACCES" });
    expect(silent.result.exitCode).toBe(0);
    expect(silent.result.stdout.toString()).toBe("b.txt:hit\n");
    await expectFault(grepTool, { pattern: "hit", paths: ["a.txt", "b.txt"] }, sb, { op: "readFile", path: "a.txt", code: "EACCES" });
  });

  scenario("ignores a failing source unlink after gzip and gunzip", async ({ root, sb }: CaseContext) : Promise<void> => {
    await fs.writeFile(path.join(root, "one.txt"), "payload");
    const compressed: RunSpecResult<unknown> = await runWithFault(gzipTool, { paths: ["one.txt"] }, sb, { op: "unlink", path: "one.txt", code: "EACCES" });
    expect(compressed.result.metadata?.files).toEqual(["one.txt"]);
    expect(await pathExists(path.join(root, "one.txt"))).toBe(true);
    expect(await pathExists(path.join(root, "one.txt.gz"))).toBe(true);
    await put(root, "two.txt", "payload");
    await runSpec(gzipTool, { paths: ["two.txt"], keep: true }, sb);
    await fs.rm(path.join(root, "two.txt"));
    const decompressed: RunSpecResult<unknown> = await runWithFault(gunzipTool, { paths: ["two.txt.gz"] }, sb, { op: "unlink", path: "two.txt.gz", code: "EACCES" });
    expect(decompressed.result.metadata?.files).toEqual(["two.txt.gz"]);
    expect(await pathExists(path.join(root, "two.txt"))).toBe(true);
    expect(await pathExists(path.join(root, "two.txt.gz"))).toBe(true);
  });

  scenario("maps an unreadable gunzip source and keeps a decompressed file", async ({ root, sb }: CaseContext) : Promise<void> => {
    await fs.writeFile(path.join(root, "src.txt"), "hello");
    await runSpec(gzipTool, { paths: ["src.txt"], keep: true }, sb);
    await fs.rm(path.join(root, "src.txt"));
    const kept: RunSpecResult<unknown> = await runSpec(gunzipTool, { paths: ["src.txt.gz"], keep: true }, sb);
    expect(kept.result.metadata?.files).toEqual(["src.txt.gz"]);
    expect(await pathExists(path.join(root, "src.txt"))).toBe(true);
    expect(await pathExists(path.join(root, "src.txt.gz"))).toBe(true);
    const stdout: RunSpecResult<unknown> = await runSpec(gunzipTool, { paths: ["src.txt.gz"], stdout: true, keep: true }, sb);
    expect(stdout.result.stdout.toString()).toBe("hello");
    await expectFault(gunzipTool, { paths: ["src.txt.gz"] }, sb, { op: "readFile", path: "src.txt.gz", code: "EACCES" });
  });

  scenario("falls back to numeric ids and an unreadable group table", async ({ sb }: CaseContext) : Promise<void> => {
    const full: RunSpecResult<unknown> = await runWithFault(idTool, {}, sb, { op: "readFile", path: "/etc/group", code: "EACCES" });
    expect(full.result.metadata?.uid).toBe(os.userInfo().uid);
    const originalUid: (() => number) | undefined = process.getuid;
    const originalGid: (() => number) | undefined = process.getgid;
    process.getuid = undefined;
    process.getgid = undefined;
    try {
      const fallback: RunSpecResult<unknown> = await runSpec(idTool, { only: "group" }, sb);
      expect(fallback.result.metadata?.gid).toBe(os.userInfo().gid);
    } finally {
      process.getuid = originalUid;
      process.getgid = originalGid;
    }
  });

  scenario("maps ln destination stat and unlink failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "a.txt");
    await expectFault(lnTool, { source: "a.txt", destination: "dest", symbolic: true }, sb, { op: "lstat", path: "dest", code: "EACCES" });
    await put(root, "taken");
    await expectFault(lnTool, { source: "a.txt", destination: "taken", symbolic: true, force: true }, sb, { op: "unlink", path: "taken", code: "EACCES" });
    await expectFault(lnTool, { source: "a.txt", destination: "taken", symbolic: true, force: true }, sb, { op: "unlink", path: "taken", code: "ENOENT" }, "exists");
  });

  scenario("renders explicit and listed symlinks with unreadable targets", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "target.txt");
    await fs.symlink("target.txt", path.join(root, "link"));
    const linked: RunSpecResult<unknown> = await runSpec(lsTool, { paths: ["link"], long: true }, sb);
    expect(linked.result.stdout.toString()).toContain("link -> target.txt");
    const broken: RunSpecResult<unknown> = await runWithFault(lsTool, { paths: ["link"], long: true }, sb, { op: "readlink", path: "link", code: "EACCES" });
    expect(broken.result.stdout.toString()).not.toContain("->");
    await fs.mkdir(path.join(root, "dir"));
    await fs.symlink("target.txt", path.join(root, "dir", "inner"));
    const listed: RunSpecResult<unknown> = await runWithFault(lsTool, { paths: ["dir"], long: true }, sb, { op: "readlink", path: path.join("dir", "inner"), code: "EACCES" });
    expect(listed.result.stdout.toString()).not.toContain("->");
  });

  scenario("maps a directory read failure and skips vanished entries", async ({ root, sb }: CaseContext) : Promise<void> => {
    await fs.mkdir(path.join(root, "blocked"));
    await expectFault(lsTool, { paths: ["blocked"] }, sb, { op: "readdir", path: "blocked", code: "EACCES" });
    await fs.mkdir(path.join(root, "mixed"));
    await put(root, path.join("mixed", "kept"));
    await put(root, path.join("mixed", "gone"));
    const listing: RunSpecResult<unknown> = await runWithFault(lsTool, { paths: ["mixed"] }, sb, { op: "lstat", path: path.join("mixed", "gone"), code: "ENOENT" });
    expect(listing.result.stdout.toString().trim()).toBe("kept");
  });

  scenario("sorts version names in both chunk directions and lists inodes", async ({ root, sb }: CaseContext) : Promise<void> => {
    for (const name of ["a", "a1", "a01"]) await put(root, name);
    for (const [expected, value] of [["a1", ["a", "a1"]], ["a1", ["a1", "a"]], ["a01", ["a1", "a01"]]] as const) {
      const sorted: RunSpecResult<unknown> = await runWithFault(lsTool, { paths: ["."], versionSort: true }, sb, { op: "readdir", path: root, value });
      expect(sorted.result.stdout.toString()).toContain(expected);
    }
    const inode: RunSpecResult<unknown> = await runSpec(lsTool, { paths: ["a"], long: true, inode: true }, sb);
    expect(inode.result.stdout.toString()).toMatch(/^\d+ /);
  });

  scenario("classifies fifo and socket entries", async ({ root, sb }: CaseContext) : Promise<void> => {
    await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
      execFile(
        "mkfifo",
        [path.join(root, "fifo")],
        (error: Error | null) : void => (error === null ? resolve() : reject(error)),
      );
    });
    const socket: string = path.join(root, "sock");
    const server: net.Server = net.createServer();
    await new Promise<void>((resolve: () => void) : net.Server => server.listen(socket, resolve));
    try {
      const listing: RunSpecResult<unknown> = await runSpec(lsTool, { paths: ["."], classify: true }, sb);
      expect(listing.result.stdout.toString()).toContain("fifo|");
      expect(listing.result.stdout.toString()).toContain("sock=");
    } finally {
      await new Promise<void>((resolve: () => void) : net.Server => server.close(() : void => resolve()));
    }
  });

  scenario("maps mkdir, mktemp and mountpoint failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await expectFault(mkdirTool, { path: "newdir" }, sb, { op: "lstat", path: "newdir", code: "EACCES" });
    await expectFault(mktempTool, { tmpdir: "tmpl", template: "tmp.XXX" }, sb, { op: "mkdir", path: "tmpl", code: "EACCES" });
    await put(root, "mount.txt");
    await expectFault(mountpointTool, { paths: ["mount.txt"] }, sb, { op: "stat", path: "mount.txt", code: "EACCES" });
  });

  scenario("maps mv referent and destination stat failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await fs.symlink("loop", path.join(root, "loop"));
    await expectFailure(mvTool, { source: "loop", destination: "out" }, sb);
    await put(root, "src.txt");
    await expectFault(mvTool, { source: "src.txt", destination: "dest.txt" }, sb, { op: "lstat", path: "dest.txt", code: "EACCES" });
    await put(root, "target.txt");
    await expectFault(mvTool, { source: "src.txt", destination: "target.txt" }, sb, { op: "lstat", path: "target.txt", code: "EACCES", skip: 1 });
  });

  scenario("maps raw and existing readlink failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "plain.txt");
    await expectFault(readlinkTool, { paths: ["plain.txt"] }, sb, { op: "readlink", path: "plain.txt", code: "EACCES" });
    await fs.symlink("b", path.join(root, "a"));
    await fs.symlink("a", path.join(root, "b"));
    await expectFailure(readlinkTool, { paths: ["a"], mode: "existing" }, sb);
  });

  scenario("resolves a canonical file and rejects a 40-link chain", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "regular.txt");
    const canonical: RunSpecResult<unknown> = await runWithFault(readlinkTool, { paths: ["regular.txt"], mode: "canonical" }, sb, { op: "realpath", path: "regular.txt", code: "ENOENT" });
    expect(canonical.result.stdout.toString().trim()).toBe(path.join(root, "regular.txt"));
    let target: string = "missing-end";
    for (let index: number = 39; index >= 0; index--) {
      await fs.symlink(target, path.join(root, `s${index}`));
      target = `s${index}`;
    }
    await expectFailure(readlinkTool, { paths: ["s0"], mode: "canonical" }, sb, "io");
  });

  scenario("maps forced and failing rm unlinks", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "gone.txt");
    const forced: RunSpecResult<unknown> = await runWithFault(rmTool, { paths: ["gone.txt"], force: true }, sb, { op: "unlink", path: "gone.txt", code: "ENOENT" });
    expect(forced.result.metadata?.removed).toEqual([]);
    await put(root, "locked.txt");
    await expectFault(rmTool, { paths: ["locked.txt"] }, sb, { op: "unlink", path: "locked.txt", code: "EACCES" });
  });

  scenario("removes rmdir parents verbosely and ignores non-empty codes", async ({ root, sb }: CaseContext) : Promise<void> => {
    await fs.mkdir(path.join(root, "p", "q"), { recursive: true });
    const parents: RunSpecResult<unknown> = await runSpec(rmdirTool, { paths: ["p/q"], parents: true, verbose: true }, sb);
    expect(parents.result.stdout.toString()).toContain("rmdir: removing directory, 'p'");
    expect(await pathExists(path.join(root, "p"))).toBe(false);
    await fs.mkdir(path.join(root, "full"));
    const notDirectory: RunSpecResult<unknown> = await runWithFault(rmdirTool, { paths: ["full"], ignoreNonEmpty: true }, sb, { op: "rmdir", path: "full", code: "ENOTDIR" });
    expect(notDirectory.result.stdout.toString()).toContain("ignoring non-empty directory 'full'");
    const existing: RunSpecResult<unknown> = await runWithFault(rmdirTool, { paths: ["full"], ignoreNonEmpty: true }, sb, { op: "rmdir", path: "full", code: "EEXIST" });
    expect(existing.result.metadata?.removed).toEqual([]);
    await expectFault(rmdirTool, { paths: ["full"] }, sb, { op: "rmdir", path: "full", code: "EACCES" });
  });

  scenario("defaults a pipe stage result without an exit code", async ({ sb }: CaseContext) : Promise<void> => {
    const original: typeof teeTool.run = teeTool.run;
    teeTool.run = (async () : Promise<{ stdout: Buffer }> => ({ stdout: Buffer.from("") })) as unknown as typeof teeTool.run;
    try {
      const result: RunSpecResult<unknown> = await runSpec(pipeTool, { stages: [{ tool: "tee", args: { content: "x" } }] }, sb);
      const stages: { exitCode: number }[] | undefined = result.result.metadata?.stages as { exitCode: number }[] | undefined;
      expect(stages?.[0]?.exitCode).toBe(0);
    } finally {
      teeTool.run = original;
    }
  });
});

describe("s-z tool fault coverage", () : void => {
  scenario("maps sed in-place read, chmod and rename failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    const file: string = path.join(root, "edit.txt");
    await fs.writeFile(file, "foo\n");
    await expectFault(sedTool, { script: "s/foo/bar/", paths: ["edit.txt"], inPlace: true }, sb, { op: "readFile", path: "edit.txt", code: "EACCES" });
    const tolerated: RunSpecResult<unknown> = await runWithFault(sedTool, { script: "s/foo/bar/", paths: ["edit.txt"], inPlace: true }, sb, { op: "chmod", path: "opencode-sed-", code: "EPERM" });
    expect(tolerated.result.metadata?.files).toEqual(["edit.txt"]);
    expect(await fs.readFile(file, "utf8")).toBe("bar\n");
    await expectFault(sedTool, { script: "s/bar/baz/", paths: ["edit.txt"], inPlace: true }, sb, { op: "rename", path: "opencode-sed-", code: "EACCES" });
  });

  scenario("maps touch lstat, create and utimes failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "touch.txt");
    await expectFault(touchTool, { paths: ["touch.txt"] }, sb, { op: "lstat", path: "touch.txt", code: "EACCES", skip: 1 });
    await expectFault(touchTool, { paths: ["added.txt"] }, sb, { op: "open", path: "added.txt", code: "EACCES" });
    await expectFault(touchTool, { paths: ["touch.txt"] }, sb, { op: "utimes", path: "touch.txt", code: "EPERM" });
  });

  scenario("maps truncate lstat, create and truncate failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "cut.txt", "abcdef");
    await expectFault(truncateTool, { paths: ["cut.txt"], size: "2" }, sb, { op: "lstat", path: "cut.txt", code: "EACCES", skip: 1 });
    await expectFault(truncateTool, { paths: ["fresh.txt"], size: "0" }, sb, { op: "open", path: "fresh.txt", code: "EACCES" });
    await expectFault(truncateTool, { paths: ["cut.txt"], size: "3" }, sb, { op: "truncate", path: "cut.txt", code: "EACCES" });
  });

  scenario("maps trash directory, info and rename failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    const previousDataHome: string | undefined = (getRuntime() as FaultRuntime).env.XDG_DATA_HOME;
    (getRuntime() as FaultRuntime).env.XDG_DATA_HOME = path.join(root, "data");
    try {
      await put(root, "a.txt", "a");
      await expectFault(trashTool, { paths: ["a.txt"] }, sb, { op: "mkdir", path: "Trash/files", code: "EACCES" });
      await expectFault(trashTool, { paths: ["a.txt"] }, sb, { op: "writeFile", path: ".trashinfo", code: "EACCES" });
      addFault({ op: "rename", path: "a.txt", code: "EXDEV" });
      await expectFault(trashTool, { paths: ["a.txt"] }, sb, { op: "unlink", path: ".trashinfo", code: "EACCES" }, "cross-device");
      await expectFault(trashTool, { paths: ["a.txt"] }, sb, { op: "rename", path: "a.txt", code: "EACCES" });
    } finally {
      if (previousDataHome === undefined) delete (getRuntime() as FaultRuntime).env.XDG_DATA_HOME;
      else (getRuntime() as FaultRuntime).env.XDG_DATA_HOME = previousDataHome;
    }
  });

  scenario("reads symlink targets and maps readlink failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "a.txt");
    await fs.symlink("a.txt", path.join(root, "link"));
    const linked: RunSpecResult<unknown> = await runSpec(statTool, { paths: ["link"] }, sb);
    expect(linked.result.stdout.toString()).toContain("'link' -> 'a.txt'");
    const followed: RunSpecResult<unknown> = await runSpec(statTool, { paths: ["link"], follow: true }, sb);
    expect(followed.result.stdout.toString()).not.toContain("->");
    const names: RunSpecResult<unknown> = await runSpec(statTool, { paths: ["a.txt", "link"], format: "%N" }, sb);
    expect(names.result.stdout.toString()).toContain("'link' -> 'a.txt'");
    expect(names.result.stdout.toString()).toContain("'a.txt'");
    const unreadable: RunSpecResult<unknown> = await runWithFault(statTool, { paths: ["link"] }, sb, { op: "readlink", path: "link", code: "EACCES" });
    expect(unreadable.result.stdout.toString()).not.toContain("->");
  });

  scenario("renders a missing birth time as a dash", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "birth.txt");
    const fake: Record<string, unknown> = {
      ...{ dev: 1, ino: 2, mode: 0o100644, nlink: 1, uid: 1, gid: 1, rdev: 0, size: 1, blksize: 4096, blocks: 8, atimeMs: 1, mtimeMs: 1, ctimeMs: 1 },
      birthtimeMs: 0, atime: new Date(1), mtime: new Date(1), ctime: new Date(1), birthtime: new Date(0),
      isFile: () : boolean => true, isDirectory: () : boolean => false, isSymbolicLink: () : boolean => false,
      isFIFO: () : boolean => false, isSocket: () : boolean => false,
      isCharacterDevice: () : boolean => false, isBlockDevice: () : boolean => false,
    };
    const formatted: RunSpecResult<unknown> = await runWithFault(statTool, { paths: ["birth.txt"], format: "%w" }, sb, { op: "lstat", path: "birth.txt", value: fake, skip: 1 });
    expect(formatted.result.stdout.toString()).toBe("-");
    const plain: RunSpecResult<unknown> = await runWithFault(statTool, { paths: ["birth.txt"] }, sb, { op: "lstat", path: "birth.txt", value: fake, skip: 1 });
    expect(plain.result.stdout.toString()).toContain(" Birth: -");
  });

  scenario("maps tar archive read and gzip failures", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "broken.tar");
    await expectFault(tarTool, { mode: "list", archive: "broken.tar" }, sb, { op: "readFile", path: "broken.tar", code: "EACCES" });
    await put(root, "bad.tgz", "not gzip");
    await expectFailure(tarTool, { mode: "list", archive: "bad.tgz" }, sb, "io");
  });

  scenario("rejects unsafe tar and zip stream member names", async ({ sb }: CaseContext) : Promise<void> => {
    const unsafe: string[] = [
      "/absolute",
      "a\u0000b",
      "../up",
    ];
    for (const member of unsafe) {
      await expectFailure(tarTool, { mode: "create", archive: "guard.tar", input: "x", member }, sb, "archive");
      await expectFailure(zipTool, { archive: "guard.zip", input: "x", member }, sb, "archive");
    }
    await expectFailure(zipTool, { archive: "guard.zip", input: "x", member: "" }, sb, "invalid");
  });

  scenario("skips a zero-byte follow read and checks abort before delaying", async ({ root, sb }: CaseContext) : Promise<void> => {
    await put(root, "abort.log", "seed\n");
    const controller: AbortController = new AbortController();
    const aborting: { then: (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) => void; } = {
      then: (_resolve: (value: unknown) => void, reject: (reason?: unknown) => void) : void => {
        controller.abort();
        reject(errnoError("ENOENT"));
      },
    };
    addFault({ op: "stat", path: "abort.log", value: aborting });
    const aborted: RunSpecResult<unknown> = await runSpec(tailTool, { paths: ["abort.log"], follow: true, timeoutMs: 5_000, intervalMs: 50 }, sb, { signal: controller.signal });
    expect(aborted.result.stdout.toString()).toBe("seed\n");
    await put(root, "empty.log", "");
    const emptyHandle: { read: () => Promise<{ bytesRead: number; buffer: Buffer }>; close: () => Promise<void>; } = {
      read: async () : Promise<{ bytesRead: number; buffer: Buffer; }> => ({
        bytesRead: 0,
        buffer: Buffer.alloc(0),
      }),
      close: async () : Promise<void> => {
        return;
      },
    };
    addFault({ op: "stat", path: "empty.log", value: { size: 4 } });
    addFault({ op: "open", path: "empty.log", value: emptyHandle });
    const empty: RunSpecResult<unknown> = await runSpec(tailTool, { paths: ["empty.log"], follow: true, timeoutMs: 100, intervalMs: 50 }, sb);
    expect(empty.result.stdout.toString()).toBe("");
  });
});
