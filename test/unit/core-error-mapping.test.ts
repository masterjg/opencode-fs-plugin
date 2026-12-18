import * as fs from "node:fs/promises";
import * as path from "node:path";
import { aroundEach, describe, expect, it, vi } from "vitest";
import { aroundFaults, type Case, failStatusRemoval, fixture, inject, ok, rejectAs, scratch, settledJob, withJobs } from "./core-error-mapping-support.js";
import { chmodDirectoryNoFollow, resolveArchiveTarget } from "../../src/core/safe-output.js";
import type { JobManager, JobStatus, JobWait } from "../../src/core/jobs.js";
import { loadEnvFile, loadEnvFiles } from "../../src/core/env-file.js";
import { magic0, magic0o000, magic0o700, magic0o755, magic1, magic1000, magic2, magic200, magic3, magic50, magic60000 } from "../magic-numbers.js";
import { type ResolvedTarget, Sandbox } from "../../src/core/sandbox.js";
import { copyTree } from "../../src/core/fsutil.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import type { RenderedResult } from "../../src/core/format.js";

type FsModule = typeof fs;

vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const { wrapFs } = await import("./core-error-mapping-proxy.js");
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
});

aroundEach(aroundFaults);

const envVanishCase = async function envVanishCase(): Promise<void> {
  const root: string = await scratch();
  const file: string = await fixture(root, [".env", "A=1\n"]);
  await rejectAs({ fault: { code: "ENOENT", op: "open", path: file }, match: { code: "not-found", message: expect.stringContaining("disappeared while opening") }, run: async () : Promise<Record<string, string>> => await loadEnvFile(file, "env") });
};

const envRawReadCase = async function envRawReadCase(): Promise<void> {
  const root: string = await scratch();
  const file: string = await fixture(root, [".env", "A=1\n"]);
  const handle: { close: () => Promise<void>; read: () => Promise<never>; stat: () => Promise<{ isFile: () => boolean; size: number }>; } = {
    close: async (): Promise<void> => await Promise.resolve(),
    read: async (): Promise<never> => {
      await Promise.resolve();
      throw Object.assign(new Error("EACCES"), { code: "EACCES" });
    },
    stat: async (): Promise<{ isFile: () => boolean; size: number }> => {
      await Promise.resolve();
      return { isFile: (): boolean => true, size: magic3 };
    },
  };
  await rejectAs({ fault: { op: "open", path: file, value: handle }, match: { code: "access" }, run: async () : Promise<Record<string, string>> => await loadEnvFiles([{ index: magic2, path: file }], magic1) });
};

const clobberRaceCase = async function clobberRaceCase(): Promise<void> {
  const root: string = await scratch();
  const source: string = await fixture(root, ["source.txt", "s"]);
  const destination: string = path.join(root, "destination.txt");
  let skipped: number = 0;
  inject({ code: "EEXIST", op: "copyFile", path: destination });
  const copied: number = await copyTree(source, destination, { concurrency: magic1, noClobber: true, onSkip: (): void => { skipped += magic1; } });
  expect(copied).toBe(magic0);
  expect(skipped).toBe(magic1);
};

const preserveFailureCase = async function preserveFailureCase(): Promise<void> {
  const root: string = await scratch();
  const source: string = await fixture(root, ["source.txt", "s"]);
  await rejectAs({ fault: { code: "EPERM", op: "chmod", path: path.join(root, "destination.txt") }, match: { code: "access" }, run: async () : Promise<number> => await copyTree(source, path.join(root, "destination.txt"), { concurrency: magic1, preserve: true }) });
};

const idFallbackCase = async function idFallbackCase(): Promise<void> {
  inject({ code: "EACCES", op: "readFile", path: "/etc/passwd" });
  vi.resetModules();
  const fresh: { lookupUser: (uid: number) => Promise<string>; resolveUid: (value: string) => Promise<number>; } = await import("../../src/core/fsutil.js");
  expect(await fresh.lookupUser(magic0)).toBe("0");
  inject({ code: "EACCES", op: "readFile", path: "/etc/passwd" });
  await expect(fresh.resolveUid("root")).rejects.toMatchObject({ code: "invalid" });
};

const chmodNotDirectoryCase = async function chmodNotDirectoryCase(): Promise<void> {
  const root: string = await scratch();
  const file: string = await fixture(root, ["plain.txt", "x"]);
  await rejectAs({ fault: { code: "EACCES", op: "open", path: file }, match: { code: "archive" }, run: async () : Promise<void> => await chmodDirectoryNoFollow(file, magic0o755) });
};

const chmodFallbackFailureCase = async function chmodFallbackFailureCase(): Promise<void> {
  const root: string = await scratch();
  const dir: string = path.join(root, "sub");
  await fs.mkdir(dir);
  inject({ code: "EACCES", op: "open", path: dir }, { code: "EPERM", op: "chmod", path: dir });
  await expect(chmodDirectoryNoFollow(dir, magic0o755)).rejects.toMatchObject({ code: "access" });
};

const linkReadCase = async function linkReadCase(): Promise<void> {
  const root: string = await scratch();
  const sandbox: Sandbox = await Sandbox.create(root);
  const target: string = await fixture(root, ["target.txt", "x"]);
  const link: string = path.join(root, "link");
  await fs.symlink(target, link);
  await rejectAs({ fault: { code: "EACCES", op: "readlink", path: link }, match: { code: "access" }, run: async () : Promise<ResolvedTarget> => await sandbox.resolveForWrite("link") });
};

const realpathFailureCase = async function realpathFailureCase(): Promise<void> {
  const root: string = await scratch();
  const sandbox: Sandbox = await Sandbox.create(root);
  const file: string = await fixture(root, ["plain.txt", "x"]);
  await rejectAs({ fault: { code: "EACCES", op: "realpath", path: file }, match: { code: "access" }, run: async () : Promise<ResolvedTarget> => await sandbox.resolveForWrite("plain.txt") });
};

const finalStatusWriteCase = async function finalStatusWriteCase(): Promise<void> {
  await withJobs({
    body: async (manager: DeepReadonly<JobManager>, dir: string): Promise<void> => {
      const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
      const job: JobStatus = await manager.start("cp", async (): Promise<RenderedResult> => await gate.promise);
      inject({ code: "EACCES", op: "writeFile", path: dir });
      gate.resolve(ok);
      const waited: JobWait = await manager.wait(job.id, magic1000);
      expect(waited.status.state).toBe("completed");
      expect(waited.result).toEqual(ok);
    },
    options: {},
  });
};

const retainedCleanupCase = async function retainedCleanupCase(): Promise<void> {
  await withJobs({
    body: async (manager: DeepReadonly<JobManager>): Promise<void> => {
      const first: JobStatus = await settledJob({ manager, tool: "cp" });
      failStatusRemoval(first);
      const second: JobStatus = await manager.start("stat", async (): Promise<RenderedResult> => {
        await Promise.resolve();
        return ok;
      });
      expect(manager.list().map((job: JobStatus): string => job.id)).toEqual([second.id]);
      await manager.wait(second.id, magic1000);
    },
    options: { retainedLimit: magic1, ttlMs: magic60000 },
  });
};

const ttlCleanupCase = async function ttlCleanupCase(): Promise<void> {
  await withJobs({
    body: async (manager: DeepReadonly<JobManager>): Promise<void> => {
      const job: JobStatus = await settledJob({ manager, tool: "stat" });
      failStatusRemoval(job);
      await new Promise<void>((resolve: () => void): void => {
        setTimeout(resolve, magic200);
      });
      expect(manager.list()).toEqual([]);
    },
    options: { ttlMs: magic50 },
  });
};

const injectedCases: readonly Case[] = [
  { check: envVanishCase, name: "reports an env file that vanishes after resolution" },
  { check: envRawReadCase, name: "wraps a raw read failure from an opened env file" },
  { check: clobberRaceCase, name: "counts a clobber race as a no-clobber skip" },
  { check: preserveFailureCase, name: "maps a preserved-metadata write failure" },
  { check: idFallbackCase, name: "falls back to numeric ids when the id tables are unreadable" },
  { check: chmodNotDirectoryCase, name: "refuses the chmod fallback when the target is not a directory" },
  { check: chmodFallbackFailureCase, name: "maps a chmod-fallback failure" },
  { check: linkReadCase, name: "maps a readlink failure while resolving a link" },
  { check: realpathFailureCase, name: "maps a canonicalization failure for an existing target" },
  { check: finalStatusWriteCase, name: "keeps the job result when the final status write fails" },
  { check: retainedCleanupCase, name: "survives a retained status-file cleanup failure" },
  { check: ttlCleanupCase, name: "survives a cleanup-TTL status-file failure" },
];

describe("injected filesystem faults", () : void => {
  injectedCases.forEach(({ name, check }: Case): void => { it(name, check); });
});

const errnoCase = async function errnoCase(): Promise<void> {
  const root: string = await scratch();
  const sandbox: Sandbox = await Sandbox.create(root);
  const locked: string = path.join(root, "locked");
  await fs.mkdir(locked);
  await fs.chmod(locked, magic0o000);
  try {
    await expect(resolveArchiveTarget(sandbox, root, "locked/target", "file")).rejects.toMatchObject({ code: "access" });
  } finally {
    await fs.chmod(locked, magic0o700);
  }
};

describe("real errno mapping", () : void => {
  it("maps an unreadable archive target to an access error", errnoCase);
});
