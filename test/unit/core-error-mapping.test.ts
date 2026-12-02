import { aroundEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { loadEnvFile, loadEnvFiles } from "../../src/core/env-file.js";
import type { RenderedResult } from "../../src/core/format.js";
import { copyTree } from "../../src/core/fsutil.js";
import { JobManager } from "../../src/core/jobs.js";
import type { JobStatus, JobWait } from "../../src/core/jobs.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { chmodDirectoryNoFollow, resolveArchiveTarget } from "../../src/core/safe-output.js";
import { makeRoot } from "../helpers.js";

/** One injected result for a mocked `node:fs/promises` call. */
interface Fault {
  readonly op: string;
  readonly code?: string;
  readonly path?: string;
  readonly value?: unknown;
}

type FsModule = typeof fs;
type FsFunction = (...args: readonly unknown[]) => unknown;

interface FaultRuntime extends Runtime {
  faults: Fault[];
  roots: string[];
}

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
 * Removes and returns the first pending fault that matches one call.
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
  const [fault]: Fault[] = faults.splice(index, 1);
  return fault;
}

/**
 * Queues one fault for the current test runtime.
 *
 * @param faults -
 */
function addFault(...faults: Fault[]): void {
  (getRuntime() as FaultRuntime).faults.push(...faults);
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

const ok: RenderedResult = { content: "ok", metadata: { ok: true } };

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  const runtime: FaultRuntime = {
    fs,
    env: { ...process.env },
    fetch: (...args: Parameters<typeof globalThis.fetch>): ReturnType<typeof globalThis.fetch> => globalThis.fetch(...args),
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
    roots: [],
  };
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await Promise.all(runtime.roots.map((root: string) : Promise<void> => fs.rm(root, { recursive: true, force: true })));
  }
});

/**
 * Creates a temporary root directory.
 *
 * @returns
 */
async function setup(): Promise<string> {
  const root: string = await makeRoot();
  (getRuntime() as FaultRuntime).roots.push(root);
  return root;
}

/**
 * Writes a fixture file and returns its path.
 *
 * @param file -
 * @param data -
 * @returns
 */
async function writeFile(file: string, data: string): Promise<string> {
  await fs.writeFile(file, data);
  return file;
}

describe("injected filesystem faults", () : void => {
  it("reports an env file that vanishes after resolution", async () : Promise<void> => {
    const root: string = await setup();
    const file: string = await writeFile(path.join(root, ".env"), "A=1\n");
    addFault({
      op: "open",
      path: file,
      code: "ENOENT",
    });
    await expect(loadEnvFile(file, "env")).rejects.toMatchObject({
      code: "not-found",
      message: expect.stringContaining("disappeared while opening"),
    });
  });

  it("wraps a raw read failure from an opened env file", async () : Promise<void> => {
    const root: string = await setup();
    const file: string = await writeFile(path.join(root, ".env"), "A=1\n");
    const handle: { stat: () => Promise<{ isFile: () => boolean; size: number }>; read: () => Promise<never>; close: () => Promise<void>; } = {
      stat: async () : Promise<{ isFile: () => boolean; size: number; }> => ({ isFile: () : boolean => true, size: 3 }),
      read: async () : Promise<never> => {
        throw errnoError("EACCES");
      },
      close: async () : Promise<void> => {
        return;
      },
    };
    addFault({
      op: "open",
      path: file,
      value: handle,
    });
    await expect(loadEnvFiles([{ path: file, index: 2 }], 1)).rejects.toMatchObject({ code: "access" });
  });

  it("counts a clobber race as a no-clobber skip", async () : Promise<void> => {
    const root: string = await setup();
    const source: string = await writeFile(path.join(root, "source.txt"), "s");
    const destination: string = path.join(root, "destination.txt");
    let skipped: number = 0;
    addFault({
      op: "copyFile",
      path: destination,
      code: "EEXIST",
    });
    expect(await copyTree(
      source,
      destination,
      {
        concurrency: 1,
        noClobber: true,
        onSkip: () : void => {
          skipped += 1;
        },
      },
    )).toBe(0);
    expect(skipped).toBe(1);
  });

  it("maps a preserved-metadata write failure", async () : Promise<void> => {
    const root: string = await setup();
    const source: string = await writeFile(path.join(root, "source.txt"), "s");
    const destination: string = path.join(root, "destination.txt");
    addFault({
      op: "chmod",
      path: destination,
      code: "EPERM",
    });
    await expect(copyTree(
      source,
      destination,
      {
        concurrency: 1,
        preserve: true,
      },
    )).rejects.toMatchObject({ code: "access" });
  });

  it("falls back to numeric ids when the id tables are unreadable", async () : Promise<void> => {
    addFault({
      op: "readFile",
      path: "/etc/passwd",
      code: "EACCES",
    });
    vi.resetModules();
    const fresh: { lookupUser(uid: number): Promise<string>; resolveUid(value: string): Promise<number>; } = await import("../../src/core/fsutil.js");
    expect(await fresh.lookupUser(0)).toBe("0");
    addFault({
      op: "readFile",
      path: "/etc/passwd",
      code: "EACCES",
    });
    await expect(fresh.resolveUid("root")).rejects.toMatchObject({ code: "invalid" });
  });

  it("refuses the chmod fallback when the target is not a directory", async () : Promise<void> => {
    const root: string = await setup();
    const file: string = await writeFile(path.join(root, "plain.txt"), "x");
    addFault({
      op: "open",
      path: file,
      code: "EACCES",
    });
    await expect(chmodDirectoryNoFollow(file, 0o755)).rejects.toMatchObject({ code: "archive" });
  });

  it("maps a chmod-fallback failure", async () : Promise<void> => {
    const root: string = await setup();
    const dir: string = path.join(root, "sub");
    await fs.mkdir(dir);
    addFault(
      {
        op: "open",
        path: dir,
        code: "EACCES",
      },
      {
        op: "chmod",
        path: dir,
        code: "EPERM",
      },
    );
    await expect(chmodDirectoryNoFollow(dir, 0o755)).rejects.toMatchObject({ code: "access" });
  });

  it("maps a readlink failure while resolving a link", async () : Promise<void> => {
    const root: string = await setup();
    const sandbox: Sandbox = await Sandbox.create(root);
    const file: string = await writeFile(path.join(root, "target.txt"), "x");
    const link: string = path.join(root, "link");
    await fs.symlink(file, link);
    addFault({
      op: "readlink",
      path: link,
      code: "EACCES",
    });
    await expect(sandbox.resolveForWrite("link")).rejects.toMatchObject({ code: "access" });
  });

  it("maps a canonicalization failure for an existing target", async () : Promise<void> => {
    const root: string = await setup();
    const sandbox: Sandbox = await Sandbox.create(root);
    const file: string = await writeFile(path.join(root, "plain.txt"), "x");
    addFault({
      op: "realpath",
      path: file,
      code: "EACCES",
    });
    await expect(sandbox.resolveForWrite("plain.txt")).rejects.toMatchObject({ code: "access" });
  });

  it("keeps the job result when the final status write fails", async () : Promise<void> => {
    const dir: string = path.join(await setup(), "jobs");
    const manager: JobManager = new JobManager({ dir });
    try {
      /** @returns */
      let release: (value: RenderedResult) => void = () : void => {
        return;
      };
      const job: JobStatus = await manager.start(
        "cp",
        () : Promise<RenderedResult> => new Promise((resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void) : void => {
          release = resolve;
        }),
      );
      addFault({
        op: "writeFile",
        path: dir,
        code: "EACCES",
      });
      release(ok);
      const waited: JobWait = await manager.wait(job.id, 1000);
      expect(waited.status.state).toBe("completed");
      expect(waited.result).toEqual(ok);
    } finally {
      manager.dispose();
    }
  });

  it("survives a retained status-file cleanup failure", async () : Promise<void> => {
    const dir: string = path.join(await setup(), "jobs");
    const manager: JobManager = new JobManager({
      dir,
      retainedLimit: 1,
      ttlMs: 60_000,
    });
    try {
      const first: JobStatus = await manager.start("cp", async () : Promise<RenderedResult> => ok);
      await manager.wait(first.id, 1000);
      addFault({
        op: "rm",
        path: first.statusPath,
        code: "EACCES",
      });
      const second: JobStatus = await manager.start("stat", async () : Promise<RenderedResult> => ok);
      expect(manager.list().map((job: JobStatus) : string => job.id)).toEqual([second.id]);
      await manager.wait(second.id, 1000);
    } finally {
      manager.dispose();
    }
  });

  it("survives a cleanup-TTL status-file failure", async () : Promise<void> => {
    const dir: string = path.join(await setup(), "jobs");
    const manager: JobManager = new JobManager({
      dir,
      ttlMs: 50,
    });
    try {
      const job: JobStatus = await manager.start("stat", async () : Promise<RenderedResult> => ok);
      await manager.wait(job.id, 1000);
      addFault({
        op: "rm",
        path: job.statusPath,
        code: "EACCES",
      });
      await new Promise((resolve: (value: unknown) => void) : NodeJS.Timeout => setTimeout(resolve, 200));
      expect(manager.list()).toEqual([]);
    } finally {
      manager.dispose();
    }
  });
});

describe("real errno mapping", () : void => {
  it("maps an unreadable archive target to an access error", async () : Promise<void> => {
    const root: string = await setup();
    const sandbox: Sandbox = await Sandbox.create(root);
    const locked: string = path.join(root, "locked");
    await fs.mkdir(locked);
    await fs.chmod(locked, 0o000);
    try {
      await expect(resolveArchiveTarget(
        sandbox,
        root,
        "locked/target",
        "file",
      )).rejects.toMatchObject({ code: "access" });
    } finally {
      await fs.chmod(locked, 0o700);
    }
  });
});
