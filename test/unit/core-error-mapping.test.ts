import { aroundEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as os from "node:os";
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

type FsModule = typeof fs;
type FsFunction = (...args: readonly unknown[]) => unknown;
interface Fault { readonly op: string; readonly code?: string; readonly path?: string; readonly value?: unknown }
interface FaultRuntime extends Runtime { faults: Fault[]; roots: string[]; }
interface Case { readonly name: string; readonly check: () => Promise<void>; }
interface JobLimits { retainedLimit?: number; ttlMs?: number; }

const ok: RenderedResult = { content: "ok", metadata: { ok: true } };

/** @param original - Real function.
 * @param op - Module function name.
 * @returns The fault-aware wrapper. */
function wrap(original: FsFunction, op: string): FsFunction {
  return (...args: readonly unknown[]): unknown => {
    const pending: Fault[] = (getRuntime() as Partial<FaultRuntime>).faults ?? [];
    const at: number = pending.findIndex(({ op: called, path: needle }: Fault): boolean => called === op && (needle === undefined || args.some((arg: unknown): boolean => String(arg).includes(needle))));
    const hit: Fault | undefined = at < 0 ? undefined : pending.splice(at, 1).at(0);
    return hit === undefined ? Reflect.apply(original, undefined, [...args]) : hit.code === undefined ? Promise.resolve(hit.value) : Promise.reject(Object.assign(new Error(hit.code), { code: hit.code }));
  };
}

vi.mock("node:fs/promises", async (): Promise<FsModule> => {
  /** @returns The proxy handler. */
  const handler: ProxyHandler<FsModule> = { get: (target: FsModule, member: string | symbol): unknown => { const value: unknown = Reflect.get(target, member); return typeof member === "string" && typeof value === "function" ? wrap(value as FsFunction, member) : value; } };
  return new Proxy(await vi.importActual<FsModule>("node:fs/promises"), handler);
});

const helpers = {
  testRuntime(): FaultRuntime { return { roots: [], faults: [], umask: (): number => 0o022, homedir: os.homedir, tmpdir: os.tmpdir, randomBytes: (size: number): Buffer => Buffer.alloc(size), clearTimeout: globalThis.clearTimeout, setTimeout: globalThis.setTimeout, now: Date.now, fetch: globalThis.fetch, env: { ...process.env }, fs }; },
  async aroundFaults(runTest: () => Promise<void>): Promise<void> { const runtime: FaultRuntime = helpers.testRuntime(); return withRuntime(runtime, runTest).finally((): Promise<void> => helpers.dropRoots(runtime.roots)); },
  async dropRoots(roots: readonly string[]): Promise<void> { for (const root of roots) await fs.rm(root, { recursive: true, force: true }); },
  track(root: string): string { (getRuntime() as FaultRuntime).roots.push(root); return root; },
  inject(...faults: Fault[]): void { (getRuntime() as FaultRuntime).faults.push(...faults); },
  async scratch(): Promise<string> { return helpers.track(await makeRoot()); },
  async fixture(root: string, entry: readonly [string, string]): Promise<string> { const full: string = path.join(root, entry[0]); await fs.writeFile(full, entry[1]); return full; },
  async rejectAs({ fault, run, match }: { fault: Fault; run: () => Promise<unknown>; match: Record<string, unknown> }): Promise<void> { helpers.inject(fault); await expect(run()).rejects.toMatchObject(match); },
  async withJobs({ options, body }: { options: JobLimits; body: (manager: JobManager, dir: string) => Promise<void> }): Promise<void> { const dir: string = path.join(await helpers.scratch(), "jobs"); const manager: JobManager = new JobManager({ dir, ...options }); try { await body(manager, dir); } finally { manager.dispose(); } },
  async settledJob({ manager, tool }: { manager: JobManager; tool: string }): Promise<JobStatus> { const job: JobStatus = await manager.start(tool, async (): Promise<RenderedResult> => ok); await manager.wait(job.id, 1000); return job; },
  failStatusRemoval(job: JobStatus): void { helpers.inject({ op: "rm", path: job.statusPath, code: "EACCES" }); },
};

const { scratch, fixture, rejectAs, withJobs, settledJob, failStatusRemoval, inject } = helpers;

aroundEach(helpers.aroundFaults);

const injectedCases: readonly Case[] = [{ check: async (): Promise<void> => { const root: string = await scratch(); const file: string = await fixture(root, [".env", "A=1\n"]); await rejectAs({ fault: { op: "open", path: file, code: "ENOENT" }, run: () => loadEnvFile(file, "env"), match: { code: "not-found", message: expect.stringContaining("disappeared while opening") } }); }, name: "reports an env file that vanishes after resolution" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const file: string = await fixture(root, [".env", "A=1\n"]); const handle: { stat: () => Promise<{ isFile: () => boolean; size: number }>; read: () => Promise<never>; close: () => Promise<void>; } = { stat: async (): Promise<{ isFile: () => boolean; size: number; }> => ({ isFile: (): boolean => true, size: 3 }), read: async (): Promise<never> => { throw Object.assign(new Error("EACCES"), { code: "EACCES" }); }, close: (): Promise<void> => Promise.resolve() }; await rejectAs({ fault: { op: "open", path: file, value: handle }, run: () => loadEnvFiles([{ path: file, index: 2 }], 1), match: { code: "access" } }); }, name: "wraps a raw read failure from an opened env file" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const source: string = await fixture(root, ["source.txt", "s"]); const destination: string = path.join(root, "destination.txt"); let skipped: number = 0; inject({ op: "copyFile", path: destination, code: "EEXIST" }); const copied: number = await copyTree(source, destination, { concurrency: 1, noClobber: true, onSkip: (): void => { skipped += 1; } }); expect(copied).toBe(0); expect(skipped).toBe(1); }, name: "counts a clobber race as a no-clobber skip" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const source: string = await fixture(root, ["source.txt", "s"]); await rejectAs({ fault: { op: "chmod", path: path.join(root, "destination.txt"), code: "EPERM" }, run: () => copyTree(source, path.join(root, "destination.txt"), { concurrency: 1, preserve: true }), match: { code: "access" } }); }, name: "maps a preserved-metadata write failure" },
  { check: async (): Promise<void> => { inject({ op: "readFile", path: "/etc/passwd", code: "EACCES" }); vi.resetModules(); const fresh: { lookupUser(uid: number): Promise<string>; resolveUid(value: string): Promise<number>; } = await import("../../src/core/fsutil.js"); expect(await fresh.lookupUser(0)).toBe("0"); inject({ op: "readFile", path: "/etc/passwd", code: "EACCES" }); await expect(fresh.resolveUid("root")).rejects.toMatchObject({ code: "invalid" }); }, name: "falls back to numeric ids when the id tables are unreadable" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const file: string = await fixture(root, ["plain.txt", "x"]); await rejectAs({ fault: { op: "open", path: file, code: "EACCES" }, run: () => chmodDirectoryNoFollow(file, 0o755), match: { code: "archive" } }); }, name: "refuses the chmod fallback when the target is not a directory" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const dir: string = path.join(root, "sub"); await fs.mkdir(dir); inject({ op: "open", path: dir, code: "EACCES" }, { op: "chmod", path: dir, code: "EPERM" }); await expect(chmodDirectoryNoFollow(dir, 0o755)).rejects.toMatchObject({ code: "access" }); }, name: "maps a chmod-fallback failure" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const sandbox: Sandbox = await Sandbox.create(root); const target: string = await fixture(root, ["target.txt", "x"]); const link: string = path.join(root, "link"); await fs.symlink(target, link); await rejectAs({ fault: { op: "readlink", path: link, code: "EACCES" }, run: () => sandbox.resolveForWrite("link"), match: { code: "access" } }); }, name: "maps a readlink failure while resolving a link" },
  { check: async (): Promise<void> => { const root: string = await scratch(); const sandbox: Sandbox = await Sandbox.create(root); const file: string = await fixture(root, ["plain.txt", "x"]); await rejectAs({ fault: { op: "realpath", path: file, code: "EACCES" }, run: () => sandbox.resolveForWrite("plain.txt"), match: { code: "access" } }); }, name: "maps a canonicalization failure for an existing target" },
  { check: async (): Promise<void> => { await withJobs({ options: {}, body: async (manager: JobManager, dir: string): Promise<void> => { /** @returns */ let release: (result: RenderedResult) => void = (): void => undefined; const job: JobStatus = await manager.start("cp", (): Promise<RenderedResult> => new Promise((resolve: (value: RenderedResult | PromiseLike<RenderedResult>) => void): void => { release = resolve; })); inject({ op: "writeFile", path: dir, code: "EACCES" }); release(ok); const waited: JobWait = await manager.wait(job.id, 1000); expect(waited.status.state).toBe("completed"); expect(waited.result).toEqual(ok); } }); }, name: "keeps the job result when the final status write fails" },
  { check: async (): Promise<void> => { await withJobs({ options: { retainedLimit: 1, ttlMs: 60_000 }, body: async (manager: JobManager): Promise<void> => { const first: JobStatus = await settledJob({ manager, tool: "cp" }); failStatusRemoval(first); const second: JobStatus = await manager.start("stat", async (): Promise<RenderedResult> => ok); expect(manager.list().map((job: JobStatus): string => job.id)).toEqual([second.id]); await manager.wait(second.id, 1000); } }); }, name: "survives a retained status-file cleanup failure" },
  { check: async (): Promise<void> => { await withJobs({ options: { ttlMs: 50 }, body: async (manager: JobManager): Promise<void> => { const job: JobStatus = await settledJob({ manager, tool: "stat" }); failStatusRemoval(job); await new Promise((resolve: (value: unknown) => void): NodeJS.Timeout => setTimeout(resolve, 200)); expect(manager.list()).toEqual([]); } }); }, name: "survives a cleanup-TTL status-file failure" },
];

describe("injected filesystem faults", () : void => {
  injectedCases.forEach(({ name, check }: Case): void => { it(name, check); });
});

const errnoSuite: string = "real errno mapping";

describe(errnoSuite, () : void => {
  const entry: Case = { check: async (): Promise<void> => { const root: string = await scratch(); const sandbox: Sandbox = await Sandbox.create(root); const locked: string = path.join(root, "locked"); await fs.mkdir(locked); await fs.chmod(locked, 0o000); try { await expect(resolveArchiveTarget(sandbox, root, "locked/target", "file")).rejects.toMatchObject({ code: "access" }); } finally { await fs.chmod(locked, 0o700); } }, name: "maps an unreadable archive target to an access error" };
  it(entry.name, entry.check);
});
