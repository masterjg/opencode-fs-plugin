import { afterEach, describe, expect, it, vi } from "vitest";
import type * as NodeFs from "node:fs/promises";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { PermissionGate, type PermissionAssertInput } from "../../src/core/permissions.js";
import { parseSchema } from "../../src/core/schema.js";
import { Sandbox } from "../../src/core/sandbox.js";
import type { ToolResult, ToolSpec } from "../../src/core/types.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { chownTool } from "../../src/tools/chown.js";
import { touchTool } from "../../src/tools/touch.js";
import { truncateTool } from "../../src/tools/truncate.js";
import { makeRoot, pathExists } from "../helpers.js";

interface ChownCall { op: "chown" | "lchown"; path: string; uid: number; gid: number }

const chownState: { calls: ChownCall[]; } = vi.hoisted(() : { calls: ChownCall[]; } => ({ calls: [] as ChownCall[] }));

// A denied owner change must never reach the syscall. Recording every real
// chown/lchown keeps the denial assertions meaningful on non-root runs, where
// the target uid/gid snapshot already equals the process uid/gid.
vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<typeof NodeFs> => {
  const actual: typeof NodeFs = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    chown: async (...args: Parameters<typeof actual.chown>) : Promise<void> => {
      chownState.calls.push({
        op: "chown",
        path: String(args[0]),
        uid: Number(args[1]),
        gid: Number(args[2]),
      });
      return actual.chown(...args);
    },
    lchown: async (...args: Parameters<typeof actual.lchown>) : Promise<void> => {
      chownState.calls.push({
        op: "lchown",
        path: String(args[0]),
        uid: Number(args[1]),
        gid: Number(args[2]),
      });
      return actual.lchown(...args);
    },
  };
});

/**
 * Captures the current chown call count.
 *
 * @returns {number}
 */
function chownMark(): number {
  return chownState.calls.length;
}

/**
 * Returns the chown calls recorded since a mark.
 *
 * @param {number} mark
 * @returns {ChownCall[]}
 */
function chownCallsSince(mark: number): ChownCall[] {
  return chownState.calls.slice(mark);
}

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  chownState.calls.length = 0;
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

interface GatedRun {
  requests: PermissionAssertInput[];
  result?: ToolResult;
  error?: unknown;
}

/**
 * Runs a tool spec with a recording permission gate.
 *
 * @param {ToolSpec<I>} spec
 * @param {unknown} raw
 * @param {Sandbox} sandbox
 * @param {(request: PermissionAssertInput) => boolean} [deny]
 * @returns {Promise<GatedRun>}
 */
async function runGated<I>(
  spec: ToolSpec<I>,
  raw: unknown,
  sandbox: Sandbox,
  deny?: (request: PermissionAssertInput) => boolean,
): Promise<GatedRun> {
  const input: I = parseSchema<I>(
    spec.schema,
    raw,
    `${spec.name} input`,
  );
  const requests: PermissionAssertInput[] = [];
  /**
   * Records requests and rejects when the deny predicate matches.
   *
   * @param {PermissionAssertInput} request
   * @returns {Promise<void>}
   */
  const assertPermission: (request: PermissionAssertInput) => Promise<void> = async (request: PermissionAssertInput): Promise<void> => {
    requests.push(request);
    if (deny?.(request) === true) throw new Error("permission denied by test");
  };
  /**
   * Builds a permission gate for one action.
   *
   * @param {string} action
   * @returns {PermissionGate}
   */
  const gateFor: (action: string) => PermissionGate = (action: string): PermissionGate =>
    new PermissionGate(
      {
        sessionID: "ses_test",
        agent: "worker",
        messageID: "msg_test",
        id: "call_test",
      },
      action,
      (full: string) : string => sandbox.resource(full),
      assertPermission,
    );
  try {
    const result: ToolResult = await spec.run(
      {
        sandbox,
        permission: gateFor(`fs_${spec.name}`),
        permissionFor: gateFor,
        concurrency: 4,
        signal: new AbortController().signal,
        tmpdir: os.tmpdir(),
      },
      input,
      {},
    );
    return { requests, result };
  } catch (error: unknown) {
    return { requests, error };
  }
}

/**
 * Denies external directory access.
 *
 * @param {PermissionAssertInput} request
 * @returns {boolean}
 */
const denyExternal: (request: PermissionAssertInput) => boolean = (request: PermissionAssertInput): boolean => request.action === "external_directory";

/**
 * Asserts that the run failed on an external directory denial.
 *
 * @param {GatedRun} run
 * @param {string} boundaryDirectory
 * @returns {void}
 */
function expectDenied(run: GatedRun, boundaryDirectory: string): void {
  expect(run.error).toBeInstanceOf(Error);
  expect((run.error as Error).message).toBe("permission denied by test");
  expect(run.requests).toHaveLength(1);
  expect(run.requests[0]).toMatchObject({
    action: "external_directory",
    resources: [`${boundaryDirectory}/*`],
  });
}

/**
 * Lists the requested resources for one action.
 *
 * @param {GatedRun} run
 * @param {string} action
 * @returns {string[]}
 */
function resourceList(run: GatedRun, action: string): string[] {
  return run.requests.filter((request: PermissionAssertInput) : boolean => request.action === action).flatMap((request: PermissionAssertInput) : string[] => request.resources);
}

/**
 * Creates a sandbox and an outside tree with a fixture file.
 *
 * @returns {Promise<{ root: string; outside: string; external: string; tree: string; sb: Sandbox; }>}
 */
async function setup(): Promise<{ root: string; outside: string; external: string; tree: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-sec-root-");
  const outside: string = await makeRoot("fs-sec-outside-");
  roots.push(root, outside);
  const external: string = path.join(outside, "target.txt");
  await fs.writeFile(external, "external");
  await fs.chmod(external, 0o640);
  const tree: string = path.join(outside, "tree");
  await fs.mkdir(path.join(tree, "sub"), { recursive: true });
  await fs.writeFile(path.join(tree, "sub/file"), "x");
  return {
    root,
    outside,
    external,
    tree,
    sb: await Sandbox.create(root),
  };
}

describe("sandbox root resolution", () : void => {
  it('returns the sandbox root for resolveForCreate(".")', async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const resolved: ResolvedTarget = await sb.resolveForCreate(".");
    expect(resolved).toEqual({
      full: sb.root,
      outside: false,
      requested: ".",
      realAncestor: sb.root,
    });
    expect(sb.root).toBe(await fs.realpath(root));
  });
});

describe("final symlink mutation gating", () : void => {
  it("gates chmod on the real external target", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(external, path.join(root, "link"));
    const beforeMode: number = (await fs.stat(external)).mode & 0o777;

    const denied: GatedRun = await runGated(
      chmodTool,
      { paths: ["link"], mode: "600" },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect((await fs.stat(external)).mode & 0o777).toBe(beforeMode);

    const allowed: GatedRun = await runGated(
      chmodTool,
      { paths: ["link"], mode: "600" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.stat(external)).mode & 0o777).toBe(0o600);
    expect(resourceList(allowed, "fs_chmod")).toContain(external);
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("follows an in-root chmod symlink without an external gate", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const target: string = path.join(root, "target");
    await fs.writeFile(target, "x");
    await fs.chmod(target, 0o640);
    await fs.symlink(target, path.join(root, "in-link"));

    const run: GatedRun = await runGated(
      chmodTool,
      { paths: ["in-link"], mode: "600" },
      sb,
    );
    expect(run.error).toBeUndefined();
    expect((await fs.stat(target)).mode & 0o777).toBe(0o600);
    expect(run.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);
    expect(resourceList(run, "fs_chmod")).toContain("target");
  });

  it("never follows traversal symlinks in recursive chmod", async () : Promise<void> => {
    const { root, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const tree: string = path.join(root, "tree");
    await fs.mkdir(tree);
    await fs.writeFile(path.join(tree, "file"), "x");
    await fs.symlink(external, path.join(tree, "external-link"));

    const run: GatedRun = await runGated(
      chmodTool,
      {
        paths: ["tree"],
        mode: "700",
        recursive: true,
      },
      sb,
    );
    expect(run.error).toBeUndefined();
    expect((await fs.stat(tree)).mode & 0o777).toBe(0o700);
    expect((await fs.stat(path.join(tree, "file"))).mode & 0o777).toBe(0o700);
    expect((await fs.stat(external)).mode & 0o777).toBe(0o640);
    expect(run.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);

    await fs.unlink(path.join(tree, "external-link"));
    const noFollow: GatedRun = await runGated(
      chmodTool,
      {
        paths: ["tree"],
        mode: "755",
        recursive: true,
        noDereference: true,
      },
      sb,
    );
    expect(noFollow.error).toBeUndefined();
    expect((await fs.stat(path.join(tree, "file"))).mode & 0o777).toBe(0o755);
  });

  it("gates chmod references before reading them", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.chmod(external, 0o600);
    const local: string = path.join(root, "local");
    await fs.writeFile(local, "x");
    await fs.chmod(local, 0o640);
    await fs.symlink(external, path.join(root, "reference"));

    const beforeMode: number = (await fs.stat(local)).mode & 0o777;
    const denied: GatedRun = await runGated(
      chmodTool,
      { paths: ["local"], reference: "reference" },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect((await fs.stat(local)).mode & 0o777).toBe(beforeMode);

    const allowed: GatedRun = await runGated(
      chmodTool,
      { paths: ["local"], reference: "reference" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.stat(local)).mode & 0o777).toBe(0o600);
    expect(resourceList(allowed, "fs_chmod")).toEqual(expect.arrayContaining([external, "local"]));
  });

  it("gates chown on the real external target", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(external, path.join(root, "link"));
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(external);

    const deniedMark: number = chownMark();
    const denied: GatedRun = await runGated(
      chownTool,
      { paths: ["link"], uid },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect(chownCallsSince(deniedMark)).toEqual([]);
    expect((await fs.lstat(external)).uid).toBe(before.uid);
    expect((await fs.lstat(external)).gid).toBe(before.gid);

    const allowedMark: number = chownMark();
    const allowed: GatedRun = await runGated(
      chownTool,
      { paths: ["link"], uid },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect(allowed.result?.metadata).toMatchObject({ changed: 1 });
    expect(resourceList(allowed, "fs_chown")).toContain(external);
    expect(chownCallsSince(allowedMark)).toEqual([
      {
        op: "chown",
        path: external,
        uid,
        gid: before.gid,
      },
    ]);
    expect((await fs.lstat(external)).uid).toBe(uid);
  });

  it("keeps external provenance through recursive chown", async () : Promise<void> => {
    const { root, tree, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(tree, path.join(root, "alias"));
    const uid: number = process.getuid?.() ?? 0;
    const treeBefore: Stats = await fs.lstat(tree);
    const subBefore: Stats = await fs.lstat(path.join(tree, "sub"));
    const fileBefore: Stats = await fs.lstat(path.join(tree, "sub/file"));

    const deniedMark: number = chownMark();
    const denied: GatedRun = await runGated(
      chownTool,
      {
        paths: ["alias"],
        uid,
        recursive: true,
      },
      sb,
      denyExternal,
    );
    expectDenied(denied, tree);
    expect(chownCallsSince(deniedMark)).toEqual([]);
    expect((await fs.lstat(tree)).uid).toBe(treeBefore.uid);
    expect((await fs.lstat(tree)).gid).toBe(treeBefore.gid);
    expect((await fs.lstat(path.join(tree, "sub"))).uid).toBe(subBefore.uid);
    expect((await fs.lstat(path.join(tree, "sub"))).gid).toBe(subBefore.gid);
    expect((await fs.lstat(path.join(tree, "sub/file"))).uid).toBe(fileBefore.uid);
    expect((await fs.lstat(path.join(tree, "sub/file"))).gid).toBe(fileBefore.gid);

    const allowedMark: number = chownMark();
    const allowed: GatedRun = await runGated(
      chownTool,
      {
        paths: ["alias"],
        uid,
        recursive: true,
      },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    const resources: string[] = resourceList(allowed, "fs_chown");
    expect(resources).toEqual(
      expect.arrayContaining([
        tree,
        path.join(tree, "sub"),
        path.join(tree, "sub/file"),
      ]),
    );
    for (const resource of resources) expect(resource.startsWith("/")).toBe(true);
    const allowedCalls: ChownCall[] = chownCallsSince(allowedMark);
    expect(allowedCalls.every((call: ChownCall) : boolean => call.op === "chown")).toBe(true);
    expect(allowedCalls.map((call: ChownCall) : string => call.path).sort()).toEqual(
      [
        tree,
        path.join(tree, "sub"),
        path.join(tree, "sub/file"),
      ].sort(),
    );
  });

  it("does not follow traversal symlinks in recursive chown", async () : Promise<void> => {
    const { root, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const tree: string = path.join(root, "tree");
    await fs.mkdir(tree);
    await fs.writeFile(path.join(tree, "file"), "x");
    await fs.symlink(external, path.join(tree, "external-link"));
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(external);

    const followMark: number = chownMark();
    const run: GatedRun = await runGated(
      chownTool,
      {
        paths: ["tree"],
        uid,
        recursive: true,
      },
      sb,
    );
    expect(run.error).toBeUndefined();
    expect((await fs.lstat(external)).uid).toBe(before.uid);
    expect(run.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);
    const followCalls: ChownCall[] = chownCallsSince(followMark);
    expect(followCalls.length).toBe(2);
    expect(followCalls.some((call: ChownCall) : boolean => call.path === external)).toBe(false);

    const noFollowMark: number = chownMark();
    const noFollow: GatedRun = await runGated(
      chownTool,
      {
        paths: ["tree"],
        uid,
        recursive: true,
        noDereference: true,
      },
      sb,
    );
    expect(noFollow.error).toBeUndefined();
    expect((await fs.lstat(external)).uid).toBe(before.uid);
    expect((await fs.lstat(path.join(tree, "external-link"))).isSymbolicLink()).toBe(true);
    const noFollowCalls: ChownCall[] = chownCallsSince(noFollowMark);
    expect(noFollowCalls.every((call: ChownCall) : boolean => call.op === "lchown")).toBe(true);
    expect(noFollowCalls.map((call: ChownCall) : string => call.path)).toContain(path.join(tree, "external-link"));
    expect(noFollowCalls.some((call: ChownCall) : boolean => call.path === external)).toBe(false);
  });

  it("gates truncate on the real external target", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(external, path.join(root, "link"));
    const before: Stats = await fs.stat(external);

    const denied: GatedRun = await runGated(
      truncateTool,
      { paths: ["link"], size: "0" },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect((await fs.stat(external)).size).toBe(before.size);
    expect((await fs.stat(external)).mtimeMs).toBe(before.mtimeMs);

    const allowed: GatedRun = await runGated(
      truncateTool,
      { paths: ["link"], size: "3" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.stat(external)).size).toBe(3);
    expect(resourceList(allowed, "fs_truncate")).toContain(external);
  });

  it("gates creation through a dangling external symlink", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const missing: string = path.join(outside, "created.txt");
    await fs.symlink(missing, path.join(root, "dangling"));

    const denied: GatedRun = await runGated(
      truncateTool,
      { paths: ["dangling"], size: "2" },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect(await pathExists(missing)).toBe(false);

    const allowed: GatedRun = await runGated(
      truncateTool,
      { paths: ["dangling"], size: "2" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.stat(missing)).size).toBe(2);
    expect(resourceList(allowed, "fs_truncate")).toContain(missing);
  });

  it("resolves in-root dangling symlinks and rejects link cycles", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const target: string = path.join(root, "created");
    await fs.symlink(target, path.join(root, "dangling"));

    const created: GatedRun = await runGated(
      truncateTool,
      { paths: ["dangling"], size: "1" },
      sb,
    );
    expect(created.error).toBeUndefined();
    expect((await fs.stat(target)).size).toBe(1);
    expect(created.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);

    await fs.symlink("cycle2", path.join(root, "cycle1"));
    await fs.symlink("cycle1", path.join(root, "cycle2"));
    const cycle: GatedRun = await runGated(
      truncateTool,
      { paths: ["cycle1"], size: "1" },
      sb,
    );
    expect(cycle.error).toMatchObject({ code: "io" });
  });

  it("gates truncate references before reading their size", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const local: string = path.join(root, "local");
    await fs.writeFile(local, "1234");
    await fs.symlink(external, path.join(root, "reference"));

    const localBefore: Stats = await fs.lstat(local);
    const denied: GatedRun = await runGated(
      truncateTool,
      { paths: ["local"], reference: "reference" },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect((await fs.stat(local)).size).toBe(localBefore.size);
    expect((await fs.stat(local)).mtimeMs).toBe(localBefore.mtimeMs);

    const allowed: GatedRun = await runGated(
      truncateTool,
      { paths: ["local"], reference: "reference" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.stat(local)).size).toBe(8);
    expect(resourceList(allowed, "fs_truncate")).toEqual(expect.arrayContaining([external, "local"]));
  });

  it("gates touch on the real external target", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(external, path.join(root, "link"));
    const before: Stats = await fs.lstat(external);

    const denied: GatedRun = await runGated(
      touchTool,
      { paths: ["link"] },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    const unchanged: Stats = await fs.lstat(external);
    expect(unchanged.atimeMs).toBe(before.atimeMs);
    expect(unchanged.mtimeMs).toBe(before.mtimeMs);

    const allowed: GatedRun = await runGated(
      touchTool,
      { paths: ["link"], date: "@1000000000" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.lstat(external)).mtime.toISOString()).toBe("2001-09-09T01:46:40.000Z");
    expect(resourceList(allowed, "fs_touch")).toContain(external);
  });

  it("gates touch creation through a dangling external symlink", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const missing: string = path.join(outside, "touched.txt");
    await fs.symlink(missing, path.join(root, "dangling"));

    const denied: GatedRun = await runGated(
      touchTool,
      { paths: ["dangling"] },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect(await pathExists(missing)).toBe(false);

    const allowed: GatedRun = await runGated(
      touchTool,
      { paths: ["dangling"] },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect(await pathExists(missing)).toBe(true);
    expect(resourceList(allowed, "fs_touch")).toContain(missing);
  });

  it("follows an in-root touch symlink and gates touch references", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const target: string = path.join(root, "target");
    await fs.writeFile(target, "x");
    const old: Date = new Date("2020-01-02T03:04:05Z");
    await fs.utimes(
      target,
      old,
      old,
    );
    await fs.symlink(target, path.join(root, "in-link"));

    const followed: GatedRun = await runGated(
      touchTool,
      { paths: ["in-link"], date: "@1000000000" },
      sb,
    );
    expect(followed.error).toBeUndefined();
    expect((await fs.lstat(target)).mtime.toISOString()).toBe("2001-09-09T01:46:40.000Z");
    expect(followed.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);
    expect(resourceList(followed, "fs_touch")).toContain("target");

    await fs.utimes(
      target,
      old,
      old,
    );
    const referenceTime: Date = new Date("2019-05-06T07:08:09Z");
    await fs.utimes(
      external,
      referenceTime,
      referenceTime,
    );
    await fs.symlink(external, path.join(root, "reference"));
    const denied: GatedRun = await runGated(
      touchTool,
      { paths: ["target"], reference: "reference" },
      sb,
      denyExternal,
    );
    expectDenied(denied, outside);
    expect((await fs.lstat(target)).mtime.toISOString()).toBe(old.toISOString());

    const allowed: GatedRun = await runGated(
      touchTool,
      { paths: ["target"], reference: "reference" },
      sb,
    );
    expect(allowed.error).toBeUndefined();
    expect((await fs.lstat(target)).mtime.toISOString()).toBe(referenceTime.toISOString());
  });

  it("resolves parent symlinks for noDereference mutations", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(outside, path.join(root, "aliasdir"));
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(external);

    const chmodDenied: GatedRun = await runGated(
      chmodTool,
      {
        paths: ["aliasdir/target.txt"],
        mode: "600",
        noDereference: true,
      },
      sb,
      denyExternal,
    );
    expectDenied(chmodDenied, outside);
    expect((await fs.stat(external)).mode & 0o777).toBe(before.mode & 0o777);

    const chmodAllowed: GatedRun = await runGated(
      chmodTool,
      {
        paths: ["aliasdir/target.txt"],
        mode: "600",
        noDereference: true,
      },
      sb,
    );
    expect(chmodAllowed.error).toBeUndefined();
    expect((await fs.stat(external)).mode & 0o777).toBe(0o600);
    expect(resourceList(chmodAllowed, "fs_chmod")).toContain(external);

    const chownDeniedMark: number = chownMark();
    const chownDenied: GatedRun = await runGated(
      chownTool,
      {
        paths: ["aliasdir/target.txt"],
        uid,
        noDereference: true,
      },
      sb,
      denyExternal,
    );
    expectDenied(chownDenied, outside);
    expect(chownCallsSince(chownDeniedMark)).toEqual([]);
    expect((await fs.lstat(external)).uid).toBe(before.uid);
    expect((await fs.lstat(external)).gid).toBe(before.gid);

    const chownAllowedMark: number = chownMark();
    const chownAllowed: GatedRun = await runGated(
      chownTool,
      {
        paths: ["aliasdir/target.txt"],
        uid,
        noDereference: true,
      },
      sb,
    );
    expect(chownAllowed.error).toBeUndefined();
    expect(resourceList(chownAllowed, "fs_chown")).toContain(external);
    expect(chownCallsSince(chownAllowedMark)).toEqual([
      {
        op: "lchown",
        path: external,
        uid,
        gid: before.gid,
      },
    ]);

    const link: string = path.join(outside, "link");
    await fs.symlink(external, link);
    const linkBefore: Stats = await fs.lstat(link);
    const linkChownDeniedMark: number = chownMark();
    const linkChownDenied: GatedRun = await runGated(
      chownTool,
      {
        paths: ["aliasdir/link"],
        uid,
        noDereference: true,
      },
      sb,
      denyExternal,
    );
    expectDenied(linkChownDenied, outside);
    expect(chownCallsSince(linkChownDeniedMark)).toEqual([]);
    expect((await fs.lstat(link)).uid).toBe(linkBefore.uid);
    expect((await fs.lstat(link)).gid).toBe(linkBefore.gid);
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);

    const linkChownAllowedMark: number = chownMark();
    const linkChownAllowed: GatedRun = await runGated(
      chownTool,
      {
        paths: ["aliasdir/link"],
        uid,
        noDereference: true,
      },
      sb,
    );
    expect(linkChownAllowed.error).toBeUndefined();
    expect(resourceList(linkChownAllowed, "fs_chown")).toContain(link);
    expect(chownCallsSince(linkChownAllowedMark)).toEqual([
      {
        op: "lchown",
        path: link,
        uid,
        gid: linkBefore.gid,
      },
    ]);
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    expect((await fs.lstat(external)).uid).toBe(before.uid);

    const targetMode: number = (await fs.stat(external)).mode & 0o777;
    const linkChmod: GatedRun = await runGated(
      chmodTool,
      {
        paths: ["aliasdir/link"],
        mode: "640",
        noDereference: true,
      },
      sb,
    );
    expect(linkChmod.error).toMatchObject({ code: "unsupported" });
    expect((await fs.stat(external)).mode & 0o777).toBe(targetMode);
  });

  it("gates noDereference touch and truncate through a parent symlink", async () : Promise<void> => {
    const { root, outside, external, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(outside, path.join(root, "aliasdir"));

    const touchBefore: Stats = await fs.lstat(external);
    const touchDenied: GatedRun = await runGated(
      touchTool,
      { paths: ["aliasdir/target.txt"], noDereference: true },
      sb,
      denyExternal,
    );
    expectDenied(touchDenied, outside);
    expect(touchDenied.requests[0]?.resources).toEqual([`${outside}/*`]);
    const touchAfter: Stats = await fs.lstat(external);
    expect(touchAfter.mtimeMs).toBe(touchBefore.mtimeMs);
    expect(touchAfter.atimeMs).toBe(touchBefore.atimeMs);

    const truncateBefore: Stats = await fs.lstat(external);
    const truncateDenied: GatedRun = await runGated(
      truncateTool,
      {
        paths: ["aliasdir/target.txt"],
        size: "0",
        noDereference: true,
      },
      sb,
      denyExternal,
    );
    expectDenied(truncateDenied, outside);
    expect(truncateDenied.requests[0]?.resources).toEqual([`${outside}/*`]);
    const truncateAfter: Stats = await fs.lstat(external);
    expect(truncateAfter.size).toBe(truncateBefore.size);
    expect(truncateAfter.mode).toBe(truncateBefore.mode);
    expect(truncateAfter.mtimeMs).toBe(truncateBefore.mtimeMs);
    expect(await fs.readFile(external, "utf8")).toBe("external");
  });

  it("refuses chown on the sandbox root before permission or mutation", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(root);
    const mark: number = chownMark();
    const run: GatedRun = await runGated(
      chownTool,
      { paths: ["."], uid },
      sb,
    );
    expect(run.error).toMatchObject({ code: "outside" });
    expect(run.requests).toHaveLength(0);
    expect(chownCallsSince(mark)).toEqual([]);
    expect((await fs.lstat(root)).uid).toBe(before.uid);
  });

  it("uses directory targets and conservative reference boundaries", async () : Promise<void> => {
    const { root, outside, tree, sb }: { root: string; outside: string; external: string; tree: string; sb: Sandbox; } = await setup();
    await fs.symlink(tree, path.join(root, "alias"));
    const local: string = path.join(root, "local");
    await fs.writeFile(local, "1234");
    await fs.chmod(local, 0o640);

    const initialTreeMode: number = (await fs.stat(tree)).mode & 0o777;
    const chmodDenied: GatedRun = await runGated(
      chmodTool,
      { paths: ["alias"], mode: "750" },
      sb,
      denyExternal,
    );
    expectDenied(chmodDenied, tree);
    expect((await fs.stat(tree)).mode & 0o777).toBe(initialTreeMode);

    const chmodAllowed: GatedRun = await runGated(
      chmodTool,
      { paths: ["alias"], mode: "750" },
      sb,
    );
    expect(chmodAllowed.error).toBeUndefined();
    expect((await fs.stat(tree)).mode & 0o777).toBe(0o750);
    expect(resourceList(chmodAllowed, "fs_chmod")).toContain(tree);

    await fs.symlink(tree, path.join(root, "reference"));
    const referenceLocalMode: number = (await fs.stat(local)).mode & 0o777;
    const chmodReferenceDenied: GatedRun = await runGated(
      chmodTool,
      { paths: ["local"], reference: "reference" },
      sb,
      denyExternal,
    );
    expectDenied(chmodReferenceDenied, outside);
    expect((await fs.stat(local)).mode & 0o777).toBe(referenceLocalMode);

    const chmodReferenceAllowed: GatedRun = await runGated(
      chmodTool,
      { paths: ["local"], reference: "reference" },
      sb,
    );
    expect(chmodReferenceAllowed.error).toBeUndefined();
    expect((await fs.stat(local)).mode & 0o777).toBe(0o750);

    const treeBefore: Stats = await fs.lstat(tree);
    const truncateTargetDenied: GatedRun = await runGated(
      truncateTool,
      { paths: ["alias"], size: "1" },
      sb,
      denyExternal,
    );
    expectDenied(truncateTargetDenied, tree);
    expect((await fs.lstat(tree)).mode).toBe(treeBefore.mode);
    expect((await fs.lstat(tree)).size).toBe(treeBefore.size);

    const referenceLocalSize: number = (await fs.lstat(local)).size;
    const referenceLocalTime: number = (await fs.lstat(local)).mtimeMs;
    const truncateReferenceDenied: GatedRun = await runGated(
      truncateTool,
      { paths: ["local"], reference: "reference" },
      sb,
      denyExternal,
    );
    expectDenied(truncateReferenceDenied, outside);
    expect((await fs.lstat(local)).size).toBe(referenceLocalSize);
    expect((await fs.lstat(local)).mtimeMs).toBe(referenceLocalTime);

    const treeSize: number = (await fs.lstat(tree)).size;
    const truncateReferenceAllowed: GatedRun = await runGated(
      truncateTool,
      { paths: ["local"], reference: "reference" },
      sb,
    );
    expect(truncateReferenceAllowed.error).toBeUndefined();
    expect((await fs.stat(local)).size).toBe(treeSize);

    const treeBeforeTouch: Stats = await fs.lstat(tree);
    const touchTargetDenied: GatedRun = await runGated(
      touchTool,
      { paths: ["alias"] },
      sb,
      denyExternal,
    );
    expectDenied(touchTargetDenied, tree);
    expect((await fs.lstat(tree)).mtimeMs).toBe(treeBeforeTouch.mtimeMs);
    expect((await fs.lstat(tree)).atimeMs).toBe(treeBeforeTouch.atimeMs);

    const treeTime: Date = new Date("2018-04-03T02:01:00Z");
    await fs.utimes(
      tree,
      treeTime,
      treeTime,
    );
    const localBefore: string = (await fs.lstat(local)).mtime.toISOString();
    const touchReferenceDenied: GatedRun = await runGated(
      touchTool,
      { paths: ["local"], reference: "reference" },
      sb,
      denyExternal,
    );
    expectDenied(touchReferenceDenied, outside);
    expect((await fs.lstat(local)).mtime.toISOString()).toBe(localBefore);

    const touchReferenceAllowed: GatedRun = await runGated(
      touchTool,
      { paths: ["local"], reference: "reference" },
      sb,
    );
    expect(touchReferenceAllowed.error).toBeUndefined();
    expect((await fs.lstat(local)).mtime.toISOString()).toBe(treeTime.toISOString());
  });
});
