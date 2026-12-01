import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { resolveCommandPaths } from "../../src/tools/command.js";
import { cpTool } from "../../src/tools/cp.js";
import { curlTool } from "../../src/tools/curl.js";
import { dfTool } from "../../src/tools/df.js";
import { findTool } from "../../src/tools/find.js";
import { makeRoot, runSpec } from "../helpers.js";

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

const faults: Fault[] = vi.hoisted(() : Fault[] => []);

/**
 * Creates an Error carrying a Node errno code.
 *
 * @param {string} code
 * @returns {Error}
 */
function errnoError(code: string): Error {
  const error: Error & { code?: string } = new Error(code);
  error.code = code;
  return error;
}

/**
 * Removes and returns the next pending fault that matches one call.
 *
 * @param {string} op
 * @param {readonly unknown[]} args
 * @returns {Fault | undefined}
 */
function takeFault(op: string, args: readonly unknown[]): Fault | undefined {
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
 * Reports whether any call argument mentions the fault's path fragment.
 *
 * @param {string} fragment
 * @param {readonly unknown[]} args
 * @returns {boolean}
 */
function matchesArg(fragment: string, args: readonly unknown[]): boolean {
  return args.some((arg: unknown) : boolean => String(arg).includes(fragment));
}

/**
 * Wraps one module function so an injected fault runs before the real call.
 *
 * @param {string} op
 * @param {FsFunction} original
 * @returns {FsFunction}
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

const realFetch: typeof fetch = globalThis.fetch;
let fetchResponses: StubResponse[] = [];

/**
 * Builds an iterable body that yields the given buffers.
 *
 * @param {readonly Buffer[]} chunks
 * @returns {AsyncIterable<Uint8Array>}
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
 * @param {readonly Buffer[]} chunks
 * @returns {StubBody}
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
 * @param {number} status
 * @param {Headers} headers
 * @param {AsyncIterable<Uint8Array> | null} body
 * @returns {void}
 */
function queueResponse(status: number, headers: Headers, body: AsyncIterable<Uint8Array> | null): void {
  fetchResponses.push({
    status,
    statusText: status === 200 ? "OK" : "Found",
    ok: status >= 200 && status < 300,
    headers,
    body,
  });
}

beforeEach(() : void => {
  fetchResponses = [];
  globalThis.fetch = (async () : Promise<Response> => {
    const next: StubResponse | undefined = fetchResponses.shift();
    if (next === undefined) throw new Error("unexpected fetch");
    return next as unknown as Response;
  }) as typeof fetch;
});

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  globalThis.fetch = realFetch;
  faults.length = 0;
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot("fs-tool-fault-");
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

describe("injected tool faults", () : void => {
  it("maps a chmod failure and honors the silent flag", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const file: string = path.join(root, "mode.txt");
    await fs.writeFile(file, "x");

    faults.push({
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

    faults.push({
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

    faults.push({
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

    faults.push({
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
    faults.push({
      op: "open",
      path: ".part",
      value: handle,
    });
    faults.push({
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
    faults.push({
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
    faults.push({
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
    faults.push({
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

    faults.push({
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

    faults.push({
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

    faults.push({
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
    faults.push({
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
    faults.push({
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
    faults.push({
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
    faults.push({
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
