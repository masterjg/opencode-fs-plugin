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

interface Fault {
  readonly op: string;
  readonly code?: string;
  readonly path?: string;
  readonly value?: unknown;
  skip?: number;
}

type FsModule = typeof fs;
type FsFunction = (...args: readonly unknown[]) => unknown;

interface StubBody extends AsyncIterable<Uint8Array> {
  cancel: () => Promise<void>;
}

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

type StatfsValue = Record<"type" | "bsize" | "blocks" | "bfree" | "bavail" | "files" | "ffree", number>;

type Row = readonly [
  name: string,
  spec: AnySpec,
  input: unknown,
  expectation: CaseExpectation | string,
  prepare?: (context: CaseContext) => void | Promise<void>,
];

type Scenario = readonly [name: string, body: (context: CaseContext) => Promise<void>];

vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<FsModule> => {
  const actual: FsModule = await importOriginal<FsModule>();
  const helpers = {
    errno: (code: string): Error => Object.assign(new Error(code), { code }),
    take: (op: string, args: readonly unknown[]): Fault | undefined => {
      const faults: Fault[] | undefined = (getRuntime() as Partial<FaultRuntime>).faults;
      if (faults === undefined) return undefined;
      const index: number = faults.findIndex((fault: Fault) : boolean => fault.op === op && (fault.path === undefined || args.some((arg: unknown) : boolean => String(arg).includes(fault.path as string))));
      if (index < 0) return undefined;
      const fault: Fault = faults[index] as Fault;
      if ((fault.skip ?? 0) > 0) {
        fault.skip = (fault.skip ?? 0) - 1;
        return undefined;
      }
      faults.splice(index, 1);
      return fault;
    },
  };
  return new Proxy(actual, {
    get(target: FsModule, property: string | symbol) : unknown {
      const value: unknown = Reflect.get(target, property);
      if (typeof property !== "string" || typeof value !== "function") return value;
      return (...args: readonly unknown[]) : unknown => {
        const fault: Fault | undefined = helpers.take(property, args);
        if (fault === undefined) return Reflect.apply(value as FsFunction, undefined, [...args]);
        if (fault.code === undefined) return Promise.resolve(fault.value);
        return Promise.reject(helpers.errno(fault.code));
      };
    },
  });
});

const F = {
  errno: (code: string): Error => Object.assign(new Error(code), { code }),
  add: (fault: Fault): void => { (getRuntime() as FaultRuntime).faults.push(fault); },
  put: async (root: string, name: string, content: string | Buffer = "x"): Promise<string> => {
    const target: string = path.join(root, name);
    await fs.writeFile(target, content);
    return target;
  },
  files: async (root: string, entries: Readonly<Record<string, string | Buffer>>): Promise<void> => {
    await Promise.all(Object.entries(entries).map(([name, content]: [string, string | Buffer]) : Promise<string> => F.put(root, name, content)));
  },
  clean: async (roots: readonly string[]): Promise<void> => {
    await Promise.all(roots.map((root: string) : Promise<void> => fs.rm(root, { recursive: true, force: true })));
  },
  state: (): { roots: string[]; faults: Fault[]; fetchResponses: StubResponse[] } => ({ roots: [], faults: [], fetchResponses: [] }),
  statfs: (type: number, blocks: number, files: number): StatfsValue => ({ type, bsize: 4096, blocks, bfree: blocks, bavail: blocks, files, ffree: files }),
  setup: async (): Promise<{ root: string; sb: Sandbox }> => {
    const root: string = await makeRoot("fs-tool-fault-");
    const sb: Sandbox = await Sandbox.create(root);
    (getRuntime() as FaultRuntime).roots.push(root);
    return { root, sb };
  },
  fail: async (spec: AnySpec, input: unknown, sb: Sandbox, code: string = "access"): Promise<void> => {
    await expect(runSpec(spec, input, sb)).rejects.toMatchObject({ code });
  },
  fault: async (spec: AnySpec, input: unknown, sb: Sandbox, fault: Fault, code: string = "access"): Promise<void> => {
    F.add(fault);
    await F.fail(spec, input, sb, code);
  },
  runFault: async (spec: AnySpec, input: unknown, sb: Sandbox, fault: Fault): Promise<RunSpecResult<unknown>> => {
    F.add(fault);
    return runSpec(spec, input, sb);
  },
  body: (chunks: readonly Buffer[]): AsyncIterable<Uint8Array> => ({
    async *[Symbol.asyncIterator]() : AsyncGenerator<Uint8Array> {
      for (const chunk of chunks) yield chunk;
    },
  }),
  cancelBody: (chunks: readonly Buffer[]): StubBody => ({
    ...F.body(chunks),
    cancel: async () : Promise<void> => {
      throw new Error("cancel failed");
    },
  }),
  queue: (status: number, headers: Headers, body: AsyncIterable<Uint8Array> | null): void => {
    (getRuntime() as FaultRuntime).fetchResponses.push({
      status,
      statusText: status === 200 ? "OK" : "Found",
      ok: status >= 200 && status < 300,
      headers,
      body,
    });
  },
  case: ([name, spec, input, expectation, prepare]: Row): ToolCase => prepare === undefined
    ? toolCase(name, spec, input, expectation)
    : toolCase(name, spec, input, { ...(typeof expectation === "string" ? { error: expectation } : expectation), before: prepare }),
};

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  const runtime: FaultRuntime = {
    umask: (): number => 0o022,
    homedir: (): string => os.homedir(),
    tmpdir: (): string => os.tmpdir(),
    randomBytes: (size: number): Buffer => Buffer.alloc(size),
    fs,
    env: { ...process.env },
    now: (): number => Date.now(),
    setTimeout: (callback: () => void, ms?: number): NodeJS.Timeout => globalThis.setTimeout(callback, ms),
    clearTimeout: (handle: NodeJS.Timeout | undefined): void => globalThis.clearTimeout(handle),
    fetch: async (): Promise<Response> => {
      const next: StubResponse | undefined = runtime.fetchResponses.shift();
      if (next === undefined) throw new Error("unexpected fetch");
      return next as unknown as Response;
    },
    ...F.state(),
  };
  try {
    await withRuntime(runtime, runTest);
  } finally {
    await F.clean(runtime.roots);
  }
});

const DSL_GROUPS: readonly (readonly [string, readonly Row[]])[] = [
  ["injected tool faults", [
    ["maps a destination lstat failure while planning a copy", cpTool, { sources: ["source.txt"], destination: "missing.txt" }, "access", async ({ root }) => {
      await F.put(root, "source.txt");
      F.add({ op: "lstat", path: path.join(root, "missing.txt"), code: "EACCES", skip: 1 });
    }],
    ["cancels a redirect body and buffers a Buffer chunk", curlTool, { url: "http://example.invalid/start" }, {
      before: (): void => {
        F.queue(302, new Headers({ location: "http://example.invalid/next" }), F.cancelBody([Buffer.from("x")]));
        F.queue(200, new Headers(), F.body([Buffer.from("done")]));
      },
      stdoutEquals: "done",
      metadata: { status: 200 },
    }],
    ["maps a destination lstat failure while checking inodes", cpTool, { sources: ["source.txt"], destination: "target.txt" }, "access", async ({ root }) => {
      await F.put(root, "source.txt", "source");
      await F.put(root, "target.txt", "target");
      F.add({ op: "lstat", path: path.join(root, "target.txt"), code: "EACCES", skip: 3 });
    }],
    ["renders an unknown filesystem type by its numeric magic", findTool, { paths: ["."], fstype: "0x1234" }, { metadata: { found: 1 } }, async ({ root }) => {
      await F.put(root, "a", "a");
      F.add({ op: "statfs", path: root, value: F.statfs(0x1234, 1, 1) });
    }],
    ["maps a statfs failure to an access error", dfTool, { paths: ["."] }, {
      before: ({ root }: CaseContext): void => { F.add({ op: "statfs", path: root, code: "EACCES" }); },
      error: "access",
    }],
    ["treats an unreadable symlink target as empty for -lname", findTool, { paths: ["."], lname: "target" }, { metadata: { found: 0 } }, async ({ root }) => {
      await fs.symlink("target", path.join(root, "link"));
      F.add({ op: "readlink", path: path.join(root, "link"), code: "EACCES" });
    }],
    ["treats an unreadable symlink target as empty for -printf %l", findTool, { paths: ["."], printf: "%l\n" }, {
      before: async ({ root }) => { await fs.symlink("target", path.join(root, "link")); F.add({ op: "readlink", path: path.join(root, "link"), code: "EACCES" }); },
      stdoutEquals: "\n",
    }],
  ]],
  ["tool branch coverage", [
    ["walks grep trees including directory entries", grepTool, { pattern: "needle", paths: ["."], recursive: true }, { exitCode: 0, stdoutContains: "b.txt:needle" }, async ({ root }) => {
      await fs.mkdir(path.join(root, "sub"));
      await F.put(root, "a.txt", "needle\n");
      await F.put(root, path.join("sub", "b.txt"), "needle\n");
    }],
    ["reports a binary grep file that does not match", grepTool, { pattern: "zzz", paths: ["bin.dat"] }, {
      before: async ({ root }) => { await F.put(root, "bin.dat", Buffer.from([0x61, 0x00, 0x62])); },
      exitCode: 1,
      stdoutEquals: "",
    }],
    ["prints each grep context row once across overlapping windows", grepTool, { pattern: "one|two", paths: ["rows.txt"], context: 1 }, { stdoutEquals: "one\ntwo\nthree\n" }, async ({ root }) => {
      await F.put(root, "rows.txt", "one\ntwo\nthree\nfour\n");
    }],
    ["maps a corrupt gunzip stdin", gunzipTool, {}, { stdin: "not gzip", error: "io" }],
    ["prefixes grep match-only output with file names and line numbers", grepTool, { pattern: "foo", paths: ["a.txt", "b.txt"], onlyMatching: true, lineNumbers: true }, { stdoutEquals: "a.txt:1:foo\nb.txt:1:foo\n" }, async ({ root }) => {
      await F.files(root, { "a.txt": "foo bar\n", "b.txt": "foo baz\n" });
    }],
    ["reads a paste file without a trailing newline", pasteTool, { paths: ["raw.txt"] }, {
      before: async ({ root }) => { await F.put(root, "raw.txt", "a\nb"); },
      stdoutEquals: "a\nb\n",
    }],
    ["prefixes grep counts with file names", grepTool, { pattern: "hit", paths: ["a.txt", "b.txt"], count: true }, { stdoutEquals: "a.txt:2\nb.txt:0\n" }, async ({ root }) => {
      await F.files(root, { "a.txt": "hit\nhit\n", "b.txt": "miss\n" });
    }],
    ["maps a failing parent removal after rmdir -p", rmdirTool, { paths: ["outer/inner"], parents: true }, {
      before: async ({ root }) => {
        await fs.mkdir(path.join(root, "outer", "inner"), { recursive: true });
        F.add({ op: "rmdir", path: "outer", code: "EACCES", skip: 1 });
      },
      error: "access",
    }],
    ["lists recursive subdirectories by their requested path", lsTool, { paths: ["tree"], recursive: true }, { stdoutContains: "tree/sub:" }, async ({ root }) => {
      await fs.mkdir(path.join(root, "tree", "sub"), { recursive: true });
      await F.put(root, path.join("tree", "sub", "leaf"));
    }],
    ["reports a source pipe stage that starts without input bytes", pipeTool, { stages: [{ tool: "tee", args: { content: "x" } }] }, {
      stdoutEquals: "x",
      check: (result: RunSpecResult<never>): void => {
        const stages: { bytesIn: number }[] | undefined = result.result.metadata.stages as { bytesIn: number }[] | undefined;
        expect(stages?.[0]?.bytesIn).toBe(0);
      },
    }],
  ]],
  ["s-z tool fault coverage", [
    ["maps a sync open failure", syncTool, { paths: ["sync.txt"] }, "access", async ({ root }) => {
      await F.put(root, "sync.txt");
      F.add({ op: "open", path: "sync.txt", code: "EACCES" });
    }],
    ["falls back to the root mount when mountinfo is unreadable", statTool, { paths: ["mount.txt"], format: "%m" }, {
      before: async ({ root }) => { await F.put(root, "mount.txt"); F.add({ op: "readFile", path: "/proc/self/mountinfo", code: "EACCES" }); },
      stdoutEquals: "/",
    }],
    ["maps a statfs failure to an access error", statTool, { paths: ["space.txt"], filesystem: true }, "access", async ({ root }) => {
      await F.put(root, "space.txt");
      F.add({ op: "statfs", path: "space.txt", code: "EACCES" });
    }],
    ["maps an unreadable zip archive", unzipTool, { archive: "broken.zip", mode: "list" }, {
      before: async ({ root }) => { F.add({ op: "readFile", path: "broken.zip", code: "EACCES" }); await F.put(root, "broken.zip"); },
      error: "access",
    }],
    ["maps a mountinfo read failure", findmntTool, {}, "io", (): void => {
      F.add({ op: "readFile", path: "/proc/self/mountinfo", code: "EIO" });
    }],
  ]],
];

const SCENARIO_GROUPS = [
  ["injected tool faults", [
    ["maps a chmod failure and honors the silent flag", async ({ root, sb }) => {
      await F.put(root, "mode.txt", "x");
      const mode: string = path.join(root, "mode.txt");
      await F.fault(chmodTool, { paths: ["mode.txt"], mode: "600" }, sb, { op: "chmod", path: mode, code: "EPERM" });
      const silent: RunSpecResult<unknown> = await F.runFault(chmodTool, { paths: ["mode.txt"], mode: "600", silent: true }, sb, { op: "chmod", path: mode, code: "EPERM" });
      expect(silent.result.metadata.changed).toEqual(["mode.txt"]);
    }],
    ["cleans up a partial download when close and removal fail", async ({ root, sb }) => {
      F.queue(200, new Headers(), F.body([Buffer.from("data")]));
      const handle: { write: () => Promise<never>; close: () => Promise<never> } = {
        write: async () : Promise<never> => { throw F.errno("EIO"); },
        close: async () : Promise<never> => { throw F.errno("EIO"); },
      };
      F.add({ op: "open", path: ".part", value: handle });
      F.add({ op: "rm", path: ".part", code: "EACCES" });
      await F.fail(curlTool, { url: "http://example.invalid/file", output: "file.bin" }, sb, "io");
      expect(await fs.readdir(root)).toEqual([]);
    }],
    ["maps a rename failure after the download handle is closed", async ({ root, sb }) => {
      F.queue(200, new Headers(), F.body([Buffer.from("data")]));
      await F.fault(curlTool, { url: "http://example.invalid/file", output: "file.bin" }, sb, { op: "rename", path: ".part", code: "EXDEV" }, "cross-device");
      expect(await fs.readdir(root)).toEqual([]);
    }],
    ["reports zero inode and block usage without dividing by zero", async ({ root, sb }) => {
      const stats: StatfsValue = F.statfs(0xef53, 0, 0);
      const space: RunSpecResult<unknown> = await F.runFault(dfTool, { paths: ["."] }, sb, { op: "statfs", path: root, value: stats });
      expect(space.result.stdout.toString()).toContain("0%");
      const inodes: RunSpecResult<unknown> = await F.runFault(dfTool, { paths: ["."], inodes: true }, sb, { op: "statfs", path: root, value: stats });
      expect(inodes.result.stdout.toString()).toContain("0%");
    }],
    ["falls back to numeric ids when the passwd and group tables are unreadable", async ({ root, sb }) => {
      await F.put(root, "a", "a");
      const user: RunSpecResult<unknown> = await F.runFault(findTool, { paths: ["."], user: "definitely-not-a-user" }, sb, { op: "readFile", path: "/etc/passwd", code: "EACCES" });
      expect(user.result.metadata.found).toBe(0);
      const group: RunSpecResult<unknown> = await F.runFault(findTool, { paths: ["."], group: "definitely-not-a-group" }, sb, { op: "readFile", path: "/etc/group", code: "EACCES" });
      expect(group.result.metadata.found).toBe(0);
    }],
    ["maps a raw command path stat failure", async ({ root }) => {
      F.add({ op: "stat", path: root, code: "EACCES" });
      await expect(resolveCommandPaths([root], root, 1)).rejects.toMatchObject({ code: "access" });
    }],
  ]],
  ["tool branch coverage", [
    ["maps grep resolve failures and the silent flag", async ({ sb }) => {
      await F.fail(grepTool, { pattern: "x", paths: ["missing.txt"] }, sb, "not-found");
      const silent: RunSpecResult<unknown> = await runSpec(grepTool, { pattern: "x", paths: ["missing.txt"], noMessages: true }, sb);
      expect(silent.result.exitCode).toBe(1);
      expect(silent.result.stdout.toString()).toBe("");
    }],
    ["skips unreadable grep targets with and without the silent flag", async ({ root, sb }) => {
      await F.put(root, "a.txt", "hit\n");
      await F.put(root, "b.txt", "hit\n");
      const silent: RunSpecResult<unknown> = await F.runFault(grepTool, { pattern: "hit", paths: ["a.txt", "b.txt"], noMessages: true }, sb, { op: "readFile", path: "a.txt", code: "EACCES" });
      expect(silent.result.exitCode).toBe(0);
      expect(silent.result.stdout.toString()).toBe("b.txt:hit\n");
      await F.fault(grepTool, { pattern: "hit", paths: ["a.txt", "b.txt"] }, sb, { op: "readFile", path: "a.txt", code: "EACCES" });
    }],
    ["ignores a failing source unlink after gzip and gunzip", async ({ root, sb }) => {
      await fs.writeFile(path.join(root, "one.txt"), "payload");
      const compressed: RunSpecResult<unknown> = await F.runFault(gzipTool, { paths: ["one.txt"] }, sb, { op: "unlink", path: "one.txt", code: "EACCES" });
      expect(compressed.result.metadata.files).toEqual(["one.txt"]);
      expect(await pathExists(path.join(root, "one.txt"))).toBe(true);
      expect(await pathExists(path.join(root, "one.txt.gz"))).toBe(true);
      await F.put(root, "two.txt", "payload");
      await runSpec(gzipTool, { paths: ["two.txt"], keep: true }, sb);
      await fs.rm(path.join(root, "two.txt"));
      const decompressed: RunSpecResult<unknown> = await F.runFault(gunzipTool, { paths: ["two.txt.gz"] }, sb, { op: "unlink", path: "two.txt.gz", code: "EACCES" });
      expect(decompressed.result.metadata.files).toEqual(["two.txt.gz"]);
      expect(await pathExists(path.join(root, "two.txt"))).toBe(true);
      expect(await pathExists(path.join(root, "two.txt.gz"))).toBe(true);
    }],
    ["maps an unreadable gunzip source and keeps a decompressed file", async ({ root, sb }) => {
      await fs.writeFile(path.join(root, "src.txt"), "hello");
      await runSpec(gzipTool, { paths: ["src.txt"], keep: true }, sb);
      await fs.rm(path.join(root, "src.txt"));
      const kept: RunSpecResult<unknown> = await runSpec(gunzipTool, { paths: ["src.txt.gz"], keep: true }, sb);
      expect(kept.result.metadata.files).toEqual(["src.txt.gz"]);
      expect(await pathExists(path.join(root, "src.txt"))).toBe(true);
      expect(await pathExists(path.join(root, "src.txt.gz"))).toBe(true);
      const stdout: RunSpecResult<unknown> = await runSpec(gunzipTool, { paths: ["src.txt.gz"], stdout: true, keep: true }, sb);
      expect(stdout.result.stdout.toString()).toBe("hello");
      await F.fault(gunzipTool, { paths: ["src.txt.gz"] }, sb, { op: "readFile", path: "src.txt.gz", code: "EACCES" });
    }],
    ["falls back to numeric ids and an unreadable group table", async ({ sb }) => {
      const full: RunSpecResult<unknown> = await F.runFault(idTool, {}, sb, { op: "readFile", path: "/etc/group", code: "EACCES" });
      expect(full.result.metadata.uid).toBe(os.userInfo().uid);
      const originalUid: (() => number) | undefined = process.getuid;
      const originalGid: (() => number) | undefined = process.getgid;
      Reflect.set(process, "getuid", undefined);
      Reflect.set(process, "getgid", undefined);
      try {
        const fallback: RunSpecResult<unknown> = await runSpec(idTool, { only: "group" }, sb);
        expect(fallback.result.metadata.gid).toBe(os.userInfo().gid);
      } finally {
        Reflect.set(process, "getuid", originalUid);
        Reflect.set(process, "getgid", originalGid);
      }
    }],
    ["maps ln destination stat and unlink failures", async (fixture) => {
      await F.files(fixture.root, { "a.txt": "x" });
      await F.fault(lnTool, { source: "a.txt", destination: "dest", symbolic: true }, fixture.sb, { op: "lstat", path: "dest", code: "EACCES" });
      await F.put(fixture.root, "taken");
      await F.fault(lnTool, { source: "a.txt", destination: "taken", symbolic: true, force: true }, fixture.sb, { op: "unlink", path: "taken", code: "EACCES" });
      await F.fault(lnTool, { source: "a.txt", destination: "taken", symbolic: true, force: true }, fixture.sb, { op: "unlink", path: "taken", code: "ENOENT" }, "exists");
    }],
    ["renders explicit and listed symlinks with unreadable targets", async ({ root, sb }) => {
      await F.put(root, "target.txt");
      await fs.symlink("target.txt", path.join(root, "link"));
      const linked: RunSpecResult<unknown> = await runSpec(lsTool, { paths: ["link"], long: true }, sb);
      expect(linked.result.stdout.toString()).toContain("link -> target.txt");
      const broken: RunSpecResult<unknown> = await F.runFault(lsTool, { paths: ["link"], long: true }, sb, { op: "readlink", path: "link", code: "EACCES" });
      expect(broken.result.stdout.toString()).not.toContain("->");
      await fs.mkdir(path.join(root, "dir"));
      await fs.symlink("target.txt", path.join(root, "dir", "inner"));
      const listed: RunSpecResult<unknown> = await F.runFault(lsTool, { paths: ["dir"], long: true }, sb, { op: "readlink", path: path.join("dir", "inner"), code: "EACCES" });
      expect(listed.result.stdout.toString()).not.toContain("->");
    }],
    ["maps a directory read failure and skips vanished entries", async ({ root, sb }) => {
      await fs.mkdir(path.join(root, "blocked"));
      await F.fault(lsTool, { paths: ["blocked"] }, sb, { op: "readdir", path: "blocked", code: "EACCES" });
      await fs.mkdir(path.join(root, "mixed"));
      await F.put(root, path.join("mixed", "kept"));
      await F.put(root, path.join("mixed", "gone"));
      const listing: RunSpecResult<unknown> = await F.runFault(lsTool, { paths: ["mixed"] }, sb, { op: "lstat", path: path.join("mixed", "gone"), code: "ENOENT" });
      expect(listing.result.stdout.toString().trim()).toBe("kept");
    }],
    ["sorts version names in both chunk directions and lists inodes", async ({ root, sb }) => {
      for (const name of ["a", "a1", "a01"]) await F.put(root, name);
      for (const [expected, value] of [["a1", ["a", "a1"]], ["a1", ["a1", "a"]], ["a01", ["a1", "a01"]]] as const) {
        const sorted: RunSpecResult<unknown> = await F.runFault(lsTool, { paths: ["."], versionSort: true }, sb, { op: "readdir", path: root, value });
        expect(sorted.result.stdout.toString()).toContain(expected);
      }
      const inode: RunSpecResult<unknown> = await runSpec(lsTool, { paths: ["a"], long: true, inode: true }, sb);
      expect(inode.result.stdout.toString()).toMatch(/^\d+ /);
    }],
    ["classifies fifo and socket entries", async ({ root, sb }) => {
      await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
        execFile("mkfifo", [path.join(root, "fifo")], (error: Error | null) : void => (error === null ? resolve() : reject(error)));
      });
      const server: net.Server = net.createServer();
      const socket: string = path.join(root, "sock");
      await new Promise<void>((resolve: () => void) : net.Server => server.listen(socket, resolve));
      try {
        const listing: RunSpecResult<unknown> = await runSpec(lsTool, { paths: ["."], classify: true }, sb);
        expect(listing.result.stdout.toString()).toContain("fifo|");
        expect(listing.result.stdout.toString()).toContain("sock=");
      } finally {
        await new Promise<void>((resolve: () => void) : net.Server => server.close(() : void => resolve()));
      }
    }],
    ["maps mkdir, mktemp and mountpoint failures", async (context) => {
      const { sb, root } = context;
      await F.fault(mkdirTool, { path: "newdir" }, sb, { op: "lstat", path: "newdir", code: "EACCES" });
      await F.put(root, "mount.txt");
      await F.fault(mktempTool, { tmpdir: "tmpl", template: "tmp.XXX" }, sb, { op: "mkdir", path: "tmpl", code: "EACCES" });
      await F.fault(mountpointTool, { paths: ["mount.txt"] }, sb, { op: "stat", path: "mount.txt", code: "EACCES" });
    }],
    ["maps mv referent and destination stat failures", async ({ root, sb }) => {
      const loop: string = path.join(root, "loop");
      await fs.symlink("loop", loop);
      await F.fail(mvTool, { source: "loop", destination: "out" }, sb);
      await F.put(root, "src.txt");
      await F.fault(mvTool, { source: "src.txt", destination: "dest.txt" }, sb, { op: "lstat", path: "dest.txt", code: "EACCES" });
      await F.put(root, "target.txt");
      await F.fault(mvTool, { source: "src.txt", destination: "target.txt" }, sb, { op: "lstat", path: "target.txt", code: "EACCES", skip: 1 });
    }],
    ["maps raw and existing readlink failures", async ({ root, sb }) => {
      await F.put(root, "plain.txt");
      await F.fault(readlinkTool, { paths: ["plain.txt"] }, sb, { op: "readlink", path: "plain.txt", code: "EACCES" });
      await fs.symlink("b", path.join(root, "a"));
      await fs.symlink("a", path.join(root, "b"));
      await F.fail(readlinkTool, { paths: ["a"], mode: "existing" }, sb);
    }],
    ["resolves a canonical file and rejects a 40-link chain", async ({ root, sb }) => {
      await F.put(root, "regular.txt");
      const canonical: RunSpecResult<unknown> = await F.runFault(readlinkTool, { paths: ["regular.txt"], mode: "canonical" }, sb, { op: "realpath", path: "regular.txt", code: "ENOENT" });
      expect(canonical.result.stdout.toString().trim()).toBe(path.join(root, "regular.txt"));
      let target: string = "missing-end";
      for (let index: number = 39; index >= 0; index--) {
        await fs.symlink(target, path.join(root, `s${index}`));
        target = `s${index}`;
      }
      await F.fail(readlinkTool, { paths: ["s0"], mode: "canonical" }, sb, "io");
    }],
    ["maps forced and failing rm unlinks", async ({ root, sb }) => {
      await F.put(root, "gone.txt");
      const forced: RunSpecResult<unknown> = await F.runFault(rmTool, { paths: ["gone.txt"], force: true }, sb, { op: "unlink", path: "gone.txt", code: "ENOENT" });
      expect(forced.result.metadata.removed).toEqual([]);
      await F.put(root, "locked.txt");
      await F.fault(rmTool, { paths: ["locked.txt"] }, sb, { op: "unlink", path: "locked.txt", code: "EACCES" });
    }],
    ["removes rmdir parents verbosely and ignores non-empty codes", async ({ root, sb }) => {
      await fs.mkdir(path.join(root, "p", "q"), { recursive: true });
      const parents: RunSpecResult<unknown> = await runSpec(rmdirTool, { paths: ["p/q"], parents: true, verbose: true }, sb);
      expect(parents.result.stdout.toString()).toContain("rmdir: removing directory, 'p'");
      expect(await pathExists(path.join(root, "p"))).toBe(false);
      await fs.mkdir(path.join(root, "full"));
      const notDirectory: RunSpecResult<unknown> = await F.runFault(rmdirTool, { paths: ["full"], ignoreNonEmpty: true }, sb, { op: "rmdir", path: "full", code: "ENOTDIR" });
      expect(notDirectory.result.stdout.toString()).toContain("ignoring non-empty directory 'full'");
      const existing: RunSpecResult<unknown> = await F.runFault(rmdirTool, { paths: ["full"], ignoreNonEmpty: true }, sb, { op: "rmdir", path: "full", code: "EEXIST" });
      expect(existing.result.metadata.removed).toEqual([]);
      await F.fault(rmdirTool, { paths: ["full"] }, sb, { op: "rmdir", path: "full", code: "EACCES" });
    }],
    ["defaults a pipe stage result without an exit code", async (context) => {
      const { sb } = context;
      const mutable: { run: typeof teeTool.run } = teeTool as unknown as { run: typeof teeTool.run };
      const original: typeof teeTool.run = mutable.run;
      mutable.run = (async () : Promise<{ stdout: Buffer }> => ({ stdout: Buffer.from("") })) as unknown as typeof teeTool.run;
      try {
        const result: RunSpecResult<unknown> = await runSpec(pipeTool, { stages: [{ tool: "tee", args: { content: "x" } }] }, sb);
        const stages: { exitCode: number }[] | undefined = result.result.metadata.stages as { exitCode: number }[] | undefined;
        expect(stages?.[0]?.exitCode).toBe(0);
      } finally {
        mutable.run = original;
      }
    }],
  ]],
  ["s-z tool fault coverage", [
    ["maps sed in-place read, chmod and rename failures", async ({ root, sb }) => {
      const file: string = await F.put(root, "edit.txt", "foo\n");
      await F.fault(sedTool, { script: "s/foo/bar/", paths: ["edit.txt"], inPlace: true }, sb, { op: "readFile", path: "edit.txt", code: "EACCES" });
      const tolerated: RunSpecResult<unknown> = await F.runFault(sedTool, { script: "s/foo/bar/", paths: ["edit.txt"], inPlace: true }, sb, { op: "chmod", path: "opencode-sed-", code: "EPERM" });
      expect(tolerated.result.metadata.files).toEqual(["edit.txt"]);
      expect(await fs.readFile(file, "utf8")).toBe("bar\n");
      await F.fault(sedTool, { script: "s/bar/baz/", paths: ["edit.txt"], inPlace: true }, sb, { op: "rename", path: "opencode-sed-", code: "EACCES" });
    }],
    ["maps touch lstat, create and utimes failures", async ({ root, sb }) => {
      await F.put(root, "touch.txt");
      await F.fault(touchTool, { paths: ["touch.txt"] }, sb, { op: "lstat", path: "touch.txt", code: "EACCES", skip: 1 });
      await F.fault(touchTool, { paths: ["added.txt"] }, sb, { op: "open", path: "added.txt", code: "EACCES" });
      await F.fault(touchTool, { paths: ["touch.txt"] }, sb, { op: "utimes", path: "touch.txt", code: "EPERM" });
    }],
    ["maps truncate lstat, create and truncate failures", async ({ root, sb }) => {
      await F.put(root, "cut.txt", "abcdef");
      await F.fault(truncateTool, { paths: ["cut.txt"], size: "2" }, sb, { op: "lstat", path: "cut.txt", code: "EACCES", skip: 1 });
      await F.fault(truncateTool, { paths: ["fresh.txt"], size: "0" }, sb, { op: "open", path: "fresh.txt", code: "EACCES" });
      await F.fault(truncateTool, { paths: ["cut.txt"], size: "3" }, sb, { op: "truncate", path: "cut.txt", code: "EACCES" });
    }],
    ["maps trash directory, info and rename failures", async ({ root, sb }) => {
      const previousDataHome: string | undefined = (getRuntime() as FaultRuntime).env.XDG_DATA_HOME;
      (getRuntime() as FaultRuntime).env.XDG_DATA_HOME = path.join(root, "data");
      try {
        await F.put(root, "a.txt", "a");
        await F.fault(trashTool, { paths: ["a.txt"] }, sb, { op: "mkdir", path: "Trash/files", code: "EACCES" });
        await F.fault(trashTool, { paths: ["a.txt"] }, sb, { op: "writeFile", path: ".trashinfo", code: "EACCES" });
        F.add({ op: "rename", path: "a.txt", code: "EXDEV" });
        await F.fault(trashTool, { paths: ["a.txt"] }, sb, { op: "unlink", path: ".trashinfo", code: "EACCES" }, "cross-device");
        await F.fault(trashTool, { paths: ["a.txt"] }, sb, { op: "rename", path: "a.txt", code: "EACCES" });
      } finally {
        if (previousDataHome === undefined) delete (getRuntime() as FaultRuntime).env.XDG_DATA_HOME;
        else (getRuntime() as FaultRuntime).env.XDG_DATA_HOME = previousDataHome;
      }
    }],
    ["reads symlink targets and maps readlink failures", async ({ root, sb }) => {
      await F.put(root, "a.txt");
      await fs.symlink("a.txt", path.join(root, "link"));
      const linked: RunSpecResult<unknown> = await runSpec(statTool, { paths: ["link"] }, sb);
      expect(linked.result.stdout.toString()).toContain("'link' -> 'a.txt'");
      const followed: RunSpecResult<unknown> = await runSpec(statTool, { paths: ["link"], follow: true }, sb);
      expect(followed.result.stdout.toString()).not.toContain("->");
      const names: RunSpecResult<unknown> = await runSpec(statTool, { paths: ["a.txt", "link"], format: "%N" }, sb);
      expect(names.result.stdout.toString()).toContain("'link' -> 'a.txt'");
      expect(names.result.stdout.toString()).toContain("'a.txt'");
      const unreadable: RunSpecResult<unknown> = await F.runFault(statTool, { paths: ["link"] }, sb, { op: "readlink", path: "link", code: "EACCES" });
      expect(unreadable.result.stdout.toString()).not.toContain("->");
    }],
    ["renders a missing birth time as a dash", async ({ root, sb }) => {
      await F.put(root, "birth.txt");
      const fake: Record<string, unknown> = {
        ...Object.fromEntries([["dev", 1], ["ino", 2], ["mode", 0o100644], ["nlink", 1], ["uid", 1], ["gid", 1], ["rdev", 0], ["size", 1], ["blksize", 4096], ["blocks", 8], ["atimeMs", 1], ["mtimeMs", 1], ["ctimeMs", 1], ["birthtimeMs", 0], ["atime", new Date(1)], ["mtime", new Date(1)], ["ctime", new Date(1)], ["birthtime", new Date(0)]]),
        isFile: () : boolean => true, isDirectory: () : boolean => false, isSymbolicLink: () : boolean => false,
        isFIFO: () : boolean => false, isSocket: () : boolean => false,
        isCharacterDevice: () : boolean => false, isBlockDevice: () : boolean => false,
      };
      const formatted: RunSpecResult<unknown> = await F.runFault(statTool, { paths: ["birth.txt"], format: "%w" }, sb, { op: "lstat", path: "birth.txt", value: fake, skip: 1 });
      expect(formatted.result.stdout.toString()).toBe("-");
      const plain: RunSpecResult<unknown> = await F.runFault(statTool, { paths: ["birth.txt"] }, sb, { op: "lstat", path: "birth.txt", value: fake, skip: 1 });
      expect(plain.result.stdout.toString()).toContain(" Birth: -");
    }],
    ["maps tar archive read and gzip failures", async ({ root, sb }) => {
      await F.put(root, "broken.tar");
      await F.fault(tarTool, { mode: "list", archive: "broken.tar" }, sb, { op: "readFile", path: "broken.tar", code: "EACCES" });
      await F.put(root, "bad.tgz", "not gzip");
      await F.fail(tarTool, { mode: "list", archive: "bad.tgz" }, sb, "io");
    }],
    ["rejects unsafe tar and zip stream member names", async ({ sb }) => {
      const unsafe: string[] = [
        "/absolute",
        "a\u0000b",
        "../up",
      ];
      for (const member of unsafe) {
        await F.fail(tarTool, { mode: "create", archive: "guard.tar", input: "x", member }, sb, "archive");
        await F.fail(zipTool, { archive: "guard.zip", input: "x", member }, sb, "archive");
      }
      await F.fail(zipTool, { archive: "guard.zip", input: "x", member: "" }, sb, "invalid");
    }],
    ["skips a zero-byte follow read and checks abort before delaying", async ({ root, sb }) => {
      await F.put(root, "abort.log", "seed\n");
      const controller: AbortController = new AbortController();
      const aborting: { then: (resolve: (value: unknown) => void, reject: (reason?: unknown) => void) => void; } = {
        then: (_resolve: (value: unknown) => void, reject: (reason?: unknown) => void) : void => {
          controller.abort();
          reject(F.errno("ENOENT"));
        },
      };
      F.add({ op: "stat", path: "abort.log", value: aborting });
      const aborted: RunSpecResult<unknown> = await runSpec(tailTool, { paths: ["abort.log"], follow: true, timeoutMs: 5_000, intervalMs: 50 }, sb, { signal: controller.signal });
      expect(aborted.result.stdout.toString()).toBe("seed\n");
      await F.put(root, "empty.log", "");
      const emptyHandle: { read: () => Promise<{ bytesRead: number; buffer: Buffer }>; close: () => Promise<void>; } = {
        read: async () : Promise<{ bytesRead: number; buffer: Buffer; }> => ({ bytesRead: 0, buffer: Buffer.alloc(0) }),
        close: async () : Promise<void> => {
          return;
        },
      };
      F.add({ op: "stat", path: "empty.log", value: { size: 4 } });
      F.add({ op: "open", path: "empty.log", value: emptyHandle });
      const empty: RunSpecResult<unknown> = await runSpec(tailTool, { paths: ["empty.log"], follow: true, timeoutMs: 100, intervalMs: 50 }, sb);
      expect(empty.result.stdout.toString()).toBe("");
    }],
  ]],
] as const satisfies readonly (readonly [string, readonly Scenario[]])[];

DSL_GROUPS.forEach(([title, rows]: readonly [string, readonly Row[]]) : void => { defineToolCases(title, F.setup, rows.map(F.case)); });
for (const [title, scenarios] of SCENARIO_GROUPS) {
  describe(title, () : void => {
    for (const [name, body] of scenarios) it(name, async () : Promise<void> => { await body(await F.setup()); });
  });
}
