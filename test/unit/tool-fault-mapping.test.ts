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
import { bufferStream, makeRoot, pathExists, runSpec } from "../helpers.js";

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
  const iterable: StubBody = {
    cancel: async () : Promise<void> => {
      throw new Error("cancel failed");
    },
    async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
      for (const chunk of chunks) yield chunk;
    },
  };
  return iterable;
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

describe("injected tool faults", () : void => {
  it("maps a chmod failure and honors the silent flag", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const file: string = path.join(root, "mode.txt");
    await fs.writeFile(file, "x");

    addFault({
      op: "chmod",
      path: file,
      code: "EPERM",
    });
    await expect(runSpec(
      chmodTool,
      {
        paths: ["mode.txt"],
        mode: "600",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "chmod",
      path: file,
      code: "EPERM",
    });
    const silent: RunSpecResult<unknown> = await runSpec(
      chmodTool,
      {
        paths: ["mode.txt"],
        mode: "600",
        silent: true,
      },
      sb,
    );
    expect(silent.result.metadata?.changed).toEqual(["mode.txt"]);
  });

  it("maps a destination lstat failure while planning a copy", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const source: string = path.join(root, "source.txt");
    await fs.writeFile(source, "x");
    const destination: string = path.join(root, "missing.txt");

    addFault({
      op: "lstat",
      path: destination,
      code: "EACCES",
      skip: 1,
    });
    await expect(runSpec(
      cpTool,
      { sources: ["source.txt"], destination: "missing.txt" },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps a destination lstat failure while checking inodes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const source: string = path.join(root, "source.txt");
    const destination: string = path.join(root, "target.txt");
    await fs.writeFile(source, "source");
    await fs.writeFile(destination, "target");

    addFault({
      op: "lstat",
      path: destination,
      code: "EACCES",
      skip: 3,
    });
    await expect(runSpec(
      cpTool,
      { sources: ["source.txt"], destination: "target.txt" },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("cancels a redirect body and buffers a Buffer chunk", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    queueResponse(
      302,
      new Headers({ location: "http://example.invalid/next" }),
      cancelableBody([Buffer.from("x")]),
    );
    queueResponse(
      200,
      new Headers(),
      bodyOf([Buffer.from("done")]),
    );
    const result: RunSpecResult<unknown> = await runSpec(
      curlTool,
      { url: "http://example.invalid/start" },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("done");
    expect(result.result.metadata?.status).toBe(200);
  });

  it("cleans up a partial download when close and removal fail", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    queueResponse(
      200,
      new Headers(),
      bodyOf([Buffer.from("data")]),
    );
    const handle: { write: () => Promise<never>; close: () => Promise<never> } = {
      write: async () : Promise<never> => {
        throw errnoError("EIO");
      },
      close: async () : Promise<never> => {
        throw errnoError("EIO");
      },
    };
    addFault({
      op: "open",
      path: ".part",
      value: handle,
    });
    addFault({
      op: "rm",
      path: ".part",
      code: "EACCES",
    });
    await expect(runSpec(
      curlTool,
      {
        url: "http://example.invalid/file",
        output: "file.bin",
      },
      sb,
    )).rejects.toMatchObject({ code: "io" });
    expect(await fs.readdir(root)).toEqual([]);
  });

  it("maps a rename failure after the download handle is closed", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    queueResponse(
      200,
      new Headers(),
      bodyOf([Buffer.from("data")]),
    );
    addFault({
      op: "rename",
      path: ".part",
      code: "EXDEV",
    });
    await expect(runSpec(
      curlTool,
      {
        url: "http://example.invalid/file",
        output: "file.bin",
      },
      sb,
    )).rejects.toMatchObject({ code: "cross-device" });
    expect(await fs.readdir(root)).toEqual([]);
  });

  it("maps a statfs failure to an access error", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    addFault({
      op: "statfs",
      path: root,
      code: "EACCES",
    });
    await expect(runSpec(
      dfTool,
      { paths: ["."] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("reports zero inode and block usage without dividing by zero", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const stats: { type: number; bsize: number; blocks: number; bfree: number; bavail: number; files: number; ffree: number } = {
      type: 0xef53,
      bsize: 4096,
      blocks: 0,
      bfree: 0,
      bavail: 0,
      files: 0,
      ffree: 0,
    };
    addFault({
      op: "statfs",
      path: root,
      value: stats,
    });
    const space: RunSpecResult<unknown> = await runSpec(
      dfTool,
      { paths: ["."] },
      sb,
    );
    expect(space.result.stdout.toString()).toContain("0%");

    addFault({
      op: "statfs",
      path: root,
      value: stats,
    });
    const inodes: RunSpecResult<unknown> = await runSpec(
      dfTool,
      {
        paths: ["."],
        inodes: true,
      },
      sb,
    );
    expect(inodes.result.stdout.toString()).toContain("0%");
  });

  it("falls back to numeric ids when the passwd and group tables are unreadable", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");

    addFault({
      op: "readFile",
      path: "/etc/passwd",
      code: "EACCES",
    });
    const user: RunSpecResult<unknown> = await runSpec(
      findTool,
      {
        paths: ["."],
        user: "definitely-not-a-user",
      },
      sb,
    );
    expect(user.result.metadata?.found).toBe(0);

    addFault({
      op: "readFile",
      path: "/etc/group",
      code: "EACCES",
    });
    const group: RunSpecResult<unknown> = await runSpec(
      findTool,
      {
        paths: ["."],
        group: "definitely-not-a-group",
      },
      sb,
    );
    expect(group.result.metadata?.found).toBe(0);
  });

  it("renders an unknown filesystem type by its numeric magic", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    addFault({
      op: "statfs",
      path: root,
      value: {
        type: 0x1234,
        bsize: 4096,
        blocks: 1,
        bfree: 1,
        bavail: 1,
        files: 1,
        ffree: 1,
      },
    });
    const result: RunSpecResult<unknown> = await runSpec(
      findTool,
      {
        paths: ["."],
        fstype: "0x1234",
      },
      sb,
    );
    expect(result.result.metadata?.found).toBe(1);
  });

  it("treats an unreadable symlink target as empty for -lname", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const link: string = path.join(root, "link");
    await fs.symlink("target", link);
    addFault({
      op: "readlink",
      path: link,
      code: "EACCES",
    });
    const result: RunSpecResult<unknown> = await runSpec(
      findTool,
      {
        paths: ["."],
        lname: "target",
      },
      sb,
    );
    expect(result.result.metadata?.found).toBe(0);
  });

  it("treats an unreadable symlink target as empty for -printf %l", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const link: string = path.join(root, "link");
    await fs.symlink("target", link);
    addFault({
      op: "readlink",
      path: link,
      code: "EACCES",
    });
    const result: RunSpecResult<unknown> = await runSpec(
      findTool,
      {
        paths: ["."],
        printf: "%l\n",
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("\n");
  });

  it("maps a raw command path stat failure", async () : Promise<void> => {
    const { root }: { root: string; sb: Sandbox; } = await setup();
    addFault({
      op: "stat",
      path: root,
      code: "EACCES",
    });
    await expect(resolveCommandPaths(
      [root],
      root,
      1,
    )).rejects.toMatchObject({ code: "access" });
  });
});

describe("tool branch coverage", () : void => {
  it("maps grep resolve failures and the silent flag", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(runSpec(
      grepTool,
      {
        pattern: "x",
        paths: ["missing.txt"],
      },
      sb,
    )).rejects.toMatchObject({ code: "not-found" });
    const silent: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "x",
        paths: ["missing.txt"],
        noMessages: true,
      },
      sb,
    );
    expect(silent.result.exitCode).toBe(1);
    expect(silent.result.stdout.toString()).toBe("");
  });

  it("walks grep trees including directory entries", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "sub"));
    await fs.writeFile(path.join(root, "a.txt"), "needle\n");
    await fs.writeFile(
      path.join(
        root,
        "sub",
        "b.txt",
      ),
      "needle\n",
    );
    const result: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "needle",
        paths: ["."],
        recursive: true,
      },
      sb,
    );
    expect(result.result.exitCode).toBe(0);
    expect(result.result.stdout.toString()).toContain("b.txt:needle");
  });

  it("skips unreadable grep targets with and without the silent flag", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a.txt"), "hit\n");
    await fs.writeFile(path.join(root, "b.txt"), "hit\n");
    addFault({
      op: "readFile",
      path: "a.txt",
      code: "EACCES",
    });
    const silent: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "hit",
        paths: ["a.txt", "b.txt"],
        noMessages: true,
      },
      sb,
    );
    expect(silent.result.exitCode).toBe(0);
    expect(silent.result.stdout.toString()).toBe("b.txt:hit\n");
    addFault({
      op: "readFile",
      path: "a.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      grepTool,
      {
        pattern: "hit",
        paths: ["a.txt", "b.txt"],
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("reports a binary grep file that does not match", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(
      path.join(root, "bin.dat"),
      Buffer.from([
        0x61,
        0x00,
        0x62,
      ]),
    );
    const result: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "zzz",
        paths: ["bin.dat"],
      },
      sb,
    );
    expect(result.result.exitCode).toBe(1);
    expect(result.result.stdout.toString()).toBe("");
  });

  it("prints each grep context row once across overlapping windows", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "rows.txt"), "one\ntwo\nthree\nfour\n");
    const result: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "one|two",
        paths: ["rows.txt"],
        context: 1,
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("one\ntwo\nthree\n");
  });

  it("prefixes grep match-only output with file names and line numbers", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a.txt"), "foo bar\n");
    await fs.writeFile(path.join(root, "b.txt"), "foo baz\n");
    const result: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "foo",
        paths: ["a.txt", "b.txt"],
        onlyMatching: true,
        lineNumbers: true,
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("a.txt:1:foo\nb.txt:1:foo\n");
  });

  it("prefixes grep counts with file names", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a.txt"), "hit\nhit\n");
    await fs.writeFile(path.join(root, "b.txt"), "miss\n");
    const result: RunSpecResult<unknown> = await runSpec(
      grepTool,
      {
        pattern: "hit",
        paths: ["a.txt", "b.txt"],
        count: true,
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("a.txt:2\nb.txt:0\n");
  });

  it("maps a corrupt gunzip stdin", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(runSpec(
      gunzipTool,
      {},
      sb,
      { stdin: bufferStream(Buffer.from("not gzip")) },
    )).rejects.toMatchObject({ code: "io" });
  });

  it("ignores a failing source unlink after gzip and gunzip", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "one.txt"), "payload");
    addFault({
      op: "unlink",
      path: "one.txt",
      code: "EACCES",
    });
    const compressed: RunSpecResult<unknown> = await runSpec(
      gzipTool,
      { paths: ["one.txt"] },
      sb,
    );
    expect(compressed.result.metadata?.files).toEqual(["one.txt"]);
    expect(await pathExists(path.join(root, "one.txt"))).toBe(true);
    expect(await pathExists(path.join(root, "one.txt.gz"))).toBe(true);

    await fs.writeFile(path.join(root, "two.txt"), "payload");
    await runSpec(
      gzipTool,
      {
        paths: ["two.txt"],
        keep: true,
      },
      sb,
    );
    await fs.rm(path.join(root, "two.txt"));
    addFault({
      op: "unlink",
      path: "two.txt.gz",
      code: "EACCES",
    });
    const decompressed: RunSpecResult<unknown> = await runSpec(
      gunzipTool,
      { paths: ["two.txt.gz"] },
      sb,
    );
    expect(decompressed.result.metadata?.files).toEqual(["two.txt.gz"]);
    expect(await pathExists(path.join(root, "two.txt"))).toBe(true);
    expect(await pathExists(path.join(root, "two.txt.gz"))).toBe(true);
  });

  it("maps an unreadable gunzip source and keeps a decompressed file", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src.txt"), "hello");
    await runSpec(
      gzipTool,
      {
        paths: ["src.txt"],
        keep: true,
      },
      sb,
    );
    await fs.rm(path.join(root, "src.txt"));
    const kept: RunSpecResult<unknown> = await runSpec(
      gunzipTool,
      {
        paths: ["src.txt.gz"],
        keep: true,
      },
      sb,
    );
    expect(kept.result.metadata?.files).toEqual(["src.txt.gz"]);
    expect(await pathExists(path.join(root, "src.txt"))).toBe(true);
    expect(await pathExists(path.join(root, "src.txt.gz"))).toBe(true);
    const stdout: RunSpecResult<unknown> = await runSpec(
      gunzipTool,
      {
        paths: ["src.txt.gz"],
        stdout: true,
        keep: true,
      },
      sb,
    );
    expect(stdout.result.stdout.toString()).toBe("hello");
    addFault({
      op: "readFile",
      path: "src.txt.gz",
      code: "EACCES",
    });
    await expect(runSpec(
      gunzipTool,
      { paths: ["src.txt.gz"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("falls back to numeric ids and an unreadable group table", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    addFault({
      op: "readFile",
      path: "/etc/group",
      code: "EACCES",
    });
    const full: RunSpecResult<unknown> = await runSpec(
      idTool,
      {},
      sb,
    );
    expect(full.result.metadata?.uid).toBe(os.userInfo().uid);
    const originalUid: (() => number) | undefined = process.getuid;
    const originalGid: (() => number) | undefined = process.getgid;
    process.getuid = undefined;
    process.getgid = undefined;
    try {
      const fallback: RunSpecResult<unknown> = await runSpec(
        idTool,
        { only: "group" },
        sb,
      );
      expect(fallback.result.metadata?.gid).toBe(os.userInfo().gid);
    } finally {
      process.getuid = originalUid;
      process.getgid = originalGid;
    }
  });

  it("maps ln destination stat and unlink failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a.txt"), "x");
    addFault({
      op: "lstat",
      path: "dest",
      code: "EACCES",
    });
    await expect(runSpec(
      lnTool,
      {
        source: "a.txt",
        destination: "dest",
        symbolic: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.writeFile(path.join(root, "taken"), "x");
    addFault({
      op: "unlink",
      path: "taken",
      code: "EACCES",
    });
    await expect(runSpec(
      lnTool,
      {
        source: "a.txt",
        destination: "taken",
        symbolic: true,
        force: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "unlink",
      path: "taken",
      code: "ENOENT",
    });
    await expect(runSpec(
      lnTool,
      {
        source: "a.txt",
        destination: "taken",
        symbolic: true,
        force: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "exists" });
  });

  it("renders explicit and listed symlinks with unreadable targets", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target.txt"), "x");
    await fs.symlink("target.txt", path.join(root, "link"));
    const linked: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["link"],
        long: true,
      },
      sb,
    );
    expect(linked.result.stdout.toString()).toContain("link -> target.txt");

    addFault({
      op: "readlink",
      path: "link",
      code: "EACCES",
    });
    const broken: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["link"],
        long: true,
      },
      sb,
    );
    expect(broken.result.stdout.toString()).not.toContain("->");

    await fs.mkdir(path.join(root, "dir"));
    await fs.symlink(
      "target.txt",
      path.join(
        root,
        "dir",
        "inner",
      ),
    );
    addFault({
      op: "readlink",
      path: path.join("dir", "inner"),
      code: "EACCES",
    });
    const listed: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["dir"],
        long: true,
      },
      sb,
    );
    expect(listed.result.stdout.toString()).not.toContain("->");
  });

  it("maps a directory read failure and skips vanished entries", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "blocked"));
    addFault({
      op: "readdir",
      path: "blocked",
      code: "EACCES",
    });
    await expect(runSpec(
      lsTool,
      { paths: ["blocked"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.mkdir(path.join(root, "mixed"));
    await fs.writeFile(
      path.join(
        root,
        "mixed",
        "kept",
      ),
      "x",
    );
    await fs.writeFile(
      path.join(
        root,
        "mixed",
        "gone",
      ),
      "x",
    );
    addFault({
      op: "lstat",
      path: path.join("mixed", "gone"),
      code: "ENOENT",
    });
    const listing: RunSpecResult<unknown> = await runSpec(
      lsTool,
      { paths: ["mixed"] },
      sb,
    );
    expect(listing.result.stdout.toString().trim()).toBe("kept");
  });

  it("sorts version names in both chunk directions and lists inodes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const names: string[] = [
      "a",
      "a1",
      "a01",
    ];
    for (const name of names) {
      await fs.writeFile(
        path.join(root, name),
        "x",
      );
    }
    addFault({
      op: "readdir",
      path: root,
      value: ["a", "a1"],
    });
    const shorter: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["."],
        versionSort: true,
      },
      sb,
    );
    expect(shorter.result.stdout.toString()).toContain("a1");
    addFault({
      op: "readdir",
      path: root,
      value: ["a1", "a"],
    });
    const longer: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["."],
        versionSort: true,
      },
      sb,
    );
    expect(longer.result.stdout.toString()).toContain("a1");
    addFault({
      op: "readdir",
      path: root,
      value: ["a1", "a01"],
    });
    const equal: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["."],
        versionSort: true,
      },
      sb,
    );
    expect(equal.result.stdout.toString()).toContain("a01");
    const inode: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["a"],
        long: true,
        inode: true,
      },
      sb,
    );
    expect(inode.result.stdout.toString()).toMatch(/^\d+ /);
  });

  it("lists recursive subdirectories by their requested path", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(
      path.join(
        root,
        "tree",
        "sub",
      ),
      { recursive: true },
    );
    await fs.writeFile(
      path.join(
        root,
        "tree",
        "sub",
        "leaf",
      ),
      "x",
    );
    const listing: RunSpecResult<unknown> = await runSpec(
      lsTool,
      {
        paths: ["tree"],
        recursive: true,
      },
      sb,
    );
    expect(listing.result.stdout.toString()).toContain("tree/sub:");
  });

  it("classifies fifo and socket entries", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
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
      const listing: RunSpecResult<unknown> = await runSpec(
        lsTool,
        {
          paths: ["."],
          classify: true,
        },
        sb,
      );
      expect(listing.result.stdout.toString()).toContain("fifo|");
      expect(listing.result.stdout.toString()).toContain("sock=");
    } finally {
      await new Promise<void>((resolve: () => void) : net.Server => server.close(() : void => resolve()));
    }
  });

  it("maps mkdir, mktemp and mountpoint failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    addFault({
      op: "lstat",
      path: "newdir",
      code: "EACCES",
    });
    await expect(runSpec(
      mkdirTool,
      { path: "newdir" },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "mkdir",
      path: "tmpl",
      code: "EACCES",
    });
    await expect(runSpec(
      mktempTool,
      {
        tmpdir: "tmpl",
        template: "tmp.XXX",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.writeFile(path.join(root, "mount.txt"), "x");
    addFault({
      op: "stat",
      path: "mount.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      mountpointTool,
      { paths: ["mount.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps mv referent and destination stat failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.symlink("loop", path.join(root, "loop"));
    await expect(runSpec(
      mvTool,
      {
        source: "loop",
        destination: "out",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.writeFile(path.join(root, "src.txt"), "x");
    addFault({
      op: "lstat",
      path: "dest.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      mvTool,
      {
        source: "src.txt",
        destination: "dest.txt",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.writeFile(path.join(root, "target.txt"), "x");
    addFault({
      op: "lstat",
      path: "target.txt",
      code: "EACCES",
      skip: 1,
    });
    await expect(runSpec(
      mvTool,
      {
        source: "src.txt",
        destination: "target.txt",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("reads a paste file without a trailing newline", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "raw.txt"), "a\nb");
    const result: RunSpecResult<unknown> = await runSpec(
      pasteTool,
      { paths: ["raw.txt"] },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("a\nb\n");
  });

  it("maps raw and existing readlink failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "plain.txt"), "x");
    addFault({
      op: "readlink",
      path: "plain.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      readlinkTool,
      { paths: ["plain.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.symlink("b", path.join(root, "a"));
    await fs.symlink("a", path.join(root, "b"));
    await expect(runSpec(
      readlinkTool,
      {
        paths: ["a"],
        mode: "existing",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("resolves a canonical file and rejects a 40-link chain", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "regular.txt"), "x");
    addFault({
      op: "realpath",
      path: "regular.txt",
      code: "ENOENT",
    });
    const canonical: RunSpecResult<unknown> = await runSpec(
      readlinkTool,
      {
        paths: ["regular.txt"],
        mode: "canonical",
      },
      sb,
    );
    expect(canonical.result.stdout.toString().trim()).toBe(path.join(root, "regular.txt"));

    let target: string = "missing-end";
    for (let index: number = 39; index >= 0; index--) {
      await fs.symlink(target, path.join(root, `s${index}`));
      target = `s${index}`;
    }
    await expect(runSpec(
      readlinkTool,
      {
        paths: ["s0"],
        mode: "canonical",
      },
      sb,
    )).rejects.toMatchObject({ code: "io" });
  });

  it("maps forced and failing rm unlinks", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "gone.txt"), "x");
    addFault({
      op: "unlink",
      path: "gone.txt",
      code: "ENOENT",
    });
    const forced: RunSpecResult<unknown> = await runSpec(
      rmTool,
      {
        paths: ["gone.txt"],
        force: true,
      },
      sb,
    );
    expect(forced.result.metadata?.removed).toEqual([]);

    await fs.writeFile(path.join(root, "locked.txt"), "x");
    addFault({
      op: "unlink",
      path: "locked.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      rmTool,
      { paths: ["locked.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("removes rmdir parents verbosely and ignores non-empty codes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(
      path.join(
        root,
        "p",
        "q",
      ),
      { recursive: true },
    );
    const parents: RunSpecResult<unknown> = await runSpec(
      rmdirTool,
      {
        paths: ["p/q"],
        parents: true,
        verbose: true,
      },
      sb,
    );
    expect(parents.result.stdout.toString()).toContain("rmdir: removing directory, 'p'");
    expect(await pathExists(path.join(root, "p"))).toBe(false);

    await fs.mkdir(path.join(root, "full"));
    addFault({
      op: "rmdir",
      path: "full",
      code: "ENOTDIR",
    });
    const notDirectory: RunSpecResult<unknown> = await runSpec(
      rmdirTool,
      {
        paths: ["full"],
        ignoreNonEmpty: true,
      },
      sb,
    );
    expect(notDirectory.result.stdout.toString()).toContain("ignoring non-empty directory 'full'");

    addFault({
      op: "rmdir",
      path: "full",
      code: "EEXIST",
    });
    const existing: RunSpecResult<unknown> = await runSpec(
      rmdirTool,
      {
        paths: ["full"],
        ignoreNonEmpty: true,
      },
      sb,
    );
    expect(existing.result.metadata?.removed).toEqual([]);

    addFault({
      op: "rmdir",
      path: "full",
      code: "EACCES",
    });
    await expect(runSpec(
      rmdirTool,
      { paths: ["full"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("reports a source pipe stage that starts without input bytes", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<unknown> = await runSpec(
      pipeTool,
      { stages: [{ tool: "tee", args: { content: "x" } }] },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("x");
    const stages: { bytesIn: number }[] | undefined = result.result.metadata?.stages as { bytesIn: number }[] | undefined;
    expect(stages?.[0]?.bytesIn).toBe(0);
  });

  it("defaults a pipe stage result without an exit code", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const original: typeof teeTool.run = teeTool.run;
    teeTool.run = (async () : Promise<{ stdout: Buffer }> => ({ stdout: Buffer.from("") })) as unknown as typeof teeTool.run;
    try {
      const result: RunSpecResult<unknown> = await runSpec(
        pipeTool,
        { stages: [{ tool: "tee", args: { content: "x" } }] },
        sb,
      );
      const stages: { exitCode: number }[] | undefined = result.result.metadata?.stages as { exitCode: number }[] | undefined;
      expect(stages?.[0]?.exitCode).toBe(0);
    } finally {
      teeTool.run = original;
    }
  });

  it("maps a failing parent removal after rmdir -p", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(
      path.join(
        root,
        "outer",
        "inner",
      ),
      { recursive: true },
    );
    addFault({
      op: "rmdir",
      path: "outer",
      code: "EACCES",
      skip: 1,
    });
    await expect(runSpec(
      rmdirTool,
      {
        paths: ["outer/inner"],
        parents: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });
});

describe("s-z tool fault coverage", () : void => {
  it("maps sed in-place read, chmod and rename failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const file: string = path.join(root, "edit.txt");
    await fs.writeFile(file, "foo\n");

    addFault({
      op: "readFile",
      path: "edit.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      sedTool,
      {
        script: "s/foo/bar/",
        paths: ["edit.txt"],
        inPlace: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "chmod",
      path: "opencode-sed-",
      code: "EPERM",
    });
    const tolerated: RunSpecResult<unknown> = await runSpec(
      sedTool,
      {
        script: "s/foo/bar/",
        paths: ["edit.txt"],
        inPlace: true,
      },
      sb,
    );
    expect(tolerated.result.metadata?.files).toEqual(["edit.txt"]);
    expect(await fs.readFile(file, "utf8")).toBe("bar\n");

    addFault({
      op: "rename",
      path: "opencode-sed-",
      code: "EACCES",
    });
    await expect(runSpec(
      sedTool,
      {
        script: "s/bar/baz/",
        paths: ["edit.txt"],
        inPlace: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps a sync open failure", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "sync.txt"), "x");
    addFault({
      op: "open",
      path: "sync.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      syncTool,
      { paths: ["sync.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps touch lstat, create and utimes failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "touch.txt"), "x");

    addFault({
      op: "lstat",
      path: "touch.txt",
      code: "EACCES",
      skip: 1,
    });
    await expect(runSpec(
      touchTool,
      { paths: ["touch.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "open",
      path: "added.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      touchTool,
      { paths: ["added.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "utimes",
      path: "touch.txt",
      code: "EPERM",
    });
    await expect(runSpec(
      touchTool,
      { paths: ["touch.txt"] },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps truncate lstat, create and truncate failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "cut.txt"), "abcdef");

    addFault({
      op: "lstat",
      path: "cut.txt",
      code: "EACCES",
      skip: 1,
    });
    await expect(runSpec(
      truncateTool,
      {
        paths: ["cut.txt"],
        size: "2",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "open",
      path: "fresh.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      truncateTool,
      {
        paths: ["fresh.txt"],
        size: "0",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    addFault({
      op: "truncate",
      path: "cut.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      truncateTool,
      {
        paths: ["cut.txt"],
        size: "3",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps trash directory, info and rename failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const previousDataHome: string | undefined = (getRuntime() as FaultRuntime).env.XDG_DATA_HOME;
    (getRuntime() as FaultRuntime).env.XDG_DATA_HOME = path.join(root, "data");
    try {
      await fs.writeFile(path.join(root, "a.txt"), "a");
      addFault({
        op: "mkdir",
        path: "Trash/files",
        code: "EACCES",
      });
      await expect(runSpec(
        trashTool,
        { paths: ["a.txt"] },
        sb,
      )).rejects.toMatchObject({ code: "access" });

      addFault({
        op: "writeFile",
        path: ".trashinfo",
        code: "EACCES",
      });
      await expect(runSpec(
        trashTool,
        { paths: ["a.txt"] },
        sb,
      )).rejects.toMatchObject({ code: "access" });

      addFault({
        op: "rename",
        path: "a.txt",
        code: "EXDEV",
      });
      addFault({
        op: "unlink",
        path: ".trashinfo",
        code: "EACCES",
      });
      await expect(runSpec(
        trashTool,
        { paths: ["a.txt"] },
        sb,
      )).rejects.toMatchObject({ code: "cross-device" });

      addFault({
        op: "rename",
        path: "a.txt",
        code: "EACCES",
      });
      await expect(runSpec(
        trashTool,
        { paths: ["a.txt"] },
        sb,
      )).rejects.toMatchObject({ code: "access" });
    } finally {
      if (previousDataHome === undefined) delete (getRuntime() as FaultRuntime).env.XDG_DATA_HOME;
      else (getRuntime() as FaultRuntime).env.XDG_DATA_HOME = previousDataHome;
    }
  });

  it("falls back to the root mount when mountinfo is unreadable", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "mount.txt"), "x");
    addFault({
      op: "readFile",
      path: "/proc/self/mountinfo",
      code: "EACCES",
    });
    const result: RunSpecResult<unknown> = await runSpec(
      statTool,
      {
        paths: ["mount.txt"],
        format: "%m",
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("/");
  });

  it("reads symlink targets and maps readlink failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a.txt"), "x");
    await fs.symlink("a.txt", path.join(root, "link"));

    const linked: RunSpecResult<unknown> = await runSpec(
      statTool,
      { paths: ["link"] },
      sb,
    );
    expect(linked.result.stdout.toString()).toContain("'link' -> 'a.txt'");

    const followed: RunSpecResult<unknown> = await runSpec(
      statTool,
      {
        paths: ["link"],
        follow: true,
      },
      sb,
    );
    expect(followed.result.stdout.toString()).not.toContain("->");

    const names: RunSpecResult<unknown> = await runSpec(
      statTool,
      {
        paths: ["a.txt", "link"],
        format: "%N",
      },
      sb,
    );
    expect(names.result.stdout.toString()).toContain("'link' -> 'a.txt'");
    expect(names.result.stdout.toString()).toContain("'a.txt'");

    addFault({
      op: "readlink",
      path: "link",
      code: "EACCES",
    });
    const unreadable: RunSpecResult<unknown> = await runSpec(
      statTool,
      { paths: ["link"] },
      sb,
    );
    expect(unreadable.result.stdout.toString()).not.toContain("->");
  });

  it("renders a missing birth time as a dash", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "birth.txt"), "x");
    const fake: Record<string, unknown> = {
      dev: 1,
      ino: 2,
      mode: 0o100644,
      nlink: 1,
      uid: 1,
      gid: 1,
      rdev: 0,
      size: 1,
      blksize: 4096,
      blocks: 8,
      atimeMs: 1,
      mtimeMs: 1,
      ctimeMs: 1,
      birthtimeMs: 0,
      atime: new Date(1),
      mtime: new Date(1),
      ctime: new Date(1),
      birthtime: new Date(0),
      isFile: () : boolean => true,
      isDirectory: () : boolean => false,
      isSymbolicLink: () : boolean => false,
      isFIFO: () : boolean => false,
      isSocket: () : boolean => false,
      isCharacterDevice: () : boolean => false,
      isBlockDevice: () : boolean => false,
    };
    addFault({
      op: "lstat",
      path: "birth.txt",
      value: fake,
      skip: 1,
    });
    const formatted: RunSpecResult<unknown> = await runSpec(
      statTool,
      {
        paths: ["birth.txt"],
        format: "%w",
      },
      sb,
    );
    expect(formatted.result.stdout.toString()).toBe("-");
    addFault({
      op: "lstat",
      path: "birth.txt",
      value: fake,
      skip: 1,
    });
    const plain: RunSpecResult<unknown> = await runSpec(
      statTool,
      { paths: ["birth.txt"] },
      sb,
    );
    expect(plain.result.stdout.toString()).toContain(" Birth: -");
  });

  it("maps a statfs failure to an access error", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "space.txt"), "x");
    addFault({
      op: "statfs",
      path: "space.txt",
      code: "EACCES",
    });
    await expect(runSpec(
      statTool,
      {
        paths: ["space.txt"],
        filesystem: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps tar archive read and gzip failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "broken.tar"), "x");
    addFault({
      op: "readFile",
      path: "broken.tar",
      code: "EACCES",
    });
    await expect(runSpec(
      tarTool,
      {
        mode: "list",
        archive: "broken.tar",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });

    await fs.writeFile(path.join(root, "bad.tgz"), "not gzip");
    await expect(runSpec(
      tarTool,
      {
        mode: "list",
        archive: "bad.tgz",
      },
      sb,
    )).rejects.toMatchObject({ code: "io" });
  });

  it("rejects unsafe tar and zip stream member names", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const unsafe: string[] = [
      "/absolute",
      "a\u0000b",
      "../up",
    ];
    for (const member of unsafe) {
      await expect(runSpec(
        tarTool,
        {
          mode: "create",
          archive: "guard.tar",
          input: "x",
          member,
        },
        sb,
      )).rejects.toMatchObject({ code: "archive" });
      await expect(runSpec(
        zipTool,
        {
          archive: "guard.zip",
          input: "x",
          member,
        },
        sb,
      )).rejects.toMatchObject({ code: "archive" });
    }
    await expect(runSpec(
      zipTool,
      {
        archive: "guard.zip",
        input: "x",
        member: "",
      },
      sb,
    )).rejects.toMatchObject({ code: "invalid" });
  });

  it("maps an unreadable zip archive", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "broken.zip"), "x");
    addFault({
      op: "readFile",
      path: "broken.zip",
      code: "EACCES",
    });
    await expect(runSpec(
      unzipTool,
      {
        archive: "broken.zip",
        mode: "list",
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("skips a zero-byte follow read and checks abort before delaying", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "abort.log"), "seed\n");
    const controller: AbortController = new AbortController();
    const aborting: { then: (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) => void; } = {
      then: (_resolve: (value: unknown) => void, reject: (reason?: unknown) => void) : void => {
        controller.abort();
        reject(errnoError("ENOENT"));
      },
    };
    addFault({
      op: "stat",
      path: "abort.log",
      value: aborting,
    });
    const aborted: RunSpecResult<unknown> = await runSpec(
      tailTool,
      {
        paths: ["abort.log"],
        follow: true,
        timeoutMs: 5_000,
        intervalMs: 50,
      },
      sb,
      { signal: controller.signal },
    );
    expect(aborted.result.stdout.toString()).toBe("seed\n");

    await fs.writeFile(path.join(root, "empty.log"), "");
    const emptyHandle: { read: () => Promise<{ bytesRead: number; buffer: Buffer }>; close: () => Promise<void>; } = {
      read: async () : Promise<{ bytesRead: number; buffer: Buffer; }> => ({
        bytesRead: 0,
        buffer: Buffer.alloc(0),
      }),
      close: async () : Promise<void> => {
        return;
      },
    };
    addFault({
      op: "stat",
      path: "empty.log",
      value: { size: 4 },
    });
    addFault({
      op: "open",
      path: "empty.log",
      value: emptyHandle,
    });
    const empty: RunSpecResult<unknown> = await runSpec(
      tailTool,
      {
        paths: ["empty.log"],
        follow: true,
        timeoutMs: 100,
        intervalMs: 50,
      },
      sb,
    );
    expect(empty.result.stdout.toString()).toBe("");
  });

  it("maps a mountinfo read failure", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    addFault({
      op: "readFile",
      path: "/proc/self/mountinfo",
      code: "EIO",
    });
    await expect(runSpec(
      findmntTool,
      {},
      sb,
    )).rejects.toMatchObject({ code: "io" });
  });
});
