import { aroundEach, describe, expect, it } from "vitest";
import type { Stats } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import { type Sandbox, type ResolvedTarget } from "../../src/core/sandbox.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { chownTool } from "../../src/tools/chown.js";
import { touchTool } from "../../src/tools/touch.js";
import { truncateTool } from "../../src/tools/truncate.js";
import type { ToolSpec } from "../../src/core/types.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import type { AnySpec } from "../cases.js";
import { runGated, type GatedRun } from "../gated.js";
import { makeRoot, makeSandbox, pathExists } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

interface ChownCall { op: "chown" | "lchown"; path: string; uid: number; gid: number }

interface ChownRuntime extends Runtime {
  chownCalls: ChownCall[];
}

type Fixture = Readonly<{ root: string; outside: string }>
  & Readonly<{ external: string; tree: string; sb: Sandbox }>;

interface DanglingOptions {
  spec: AnySpec;
  fixture: Fixture;
  missing: string;
  action: string;
  denied: unknown;
  allowed: unknown;
}

interface ReferenceTruncateOptions {
  fixture: Fixture;
  local: string;
  before: Stats;
  after: number;
}

type StatField = "size" | "mode" | "uid" | "gid" | "atimeMs" | "mtimeMs";

/**
 * Wraps the current runtime's fs so chown calls are recorded per test.
 *
 * @param runTest - Test body.
 */
async function withChownRecorder(runTest: () => Promise<void>): Promise<void> {
  const base: Runtime = getRuntime();
  const chownCalls: ChownCall[] = [];
  /**
   * Records one chown call and delegates to the base module.
   *
   * @param op -
   * @param args -
   * @returns
   */
  const record = async (op: "chown" | "lchown", args: readonly unknown[]) : Promise<void> => {
    chownCalls.push({
      op,
      path: String(args[0]),
      uid: Number(args[1]),
      gid: Number(args[2]),
    });
    await (base.fs[op] as (...values: readonly unknown[]) => Promise<void>)(...args);
  };
  const wrapped: typeof fs = new Proxy(base.fs, {
    get: (target: typeof fs, property: string | symbol): unknown =>
      property === "chown" || property === "lchown"
        ? (...args: readonly unknown[]) : Promise<void> => record(property, args)
        : Reflect.get(target, property),
  });
  await withRuntime(
    {
      ...base,
      fs: wrapped,
      chownCalls,
    } as ChownRuntime,
    runTest,
  );
}

aroundEach(withChownRecorder);

/**
 * Captures the current chown call count.
 *
 * @returns
 */
function chownMark(): number {
  return (getRuntime() as ChownRuntime).chownCalls.length;
}

/**
 * Returns the chown calls recorded since a mark.
 *
 * @param mark -
 * @returns
 */
function chownCallsSince(mark: number): ChownCall[] {
  return (getRuntime() as ChownRuntime).chownCalls.slice(mark);
}

/**
 * Denies external directory access.
 *
 * @param request -
 * @returns
 */
function denyExternal({ action }: PermissionAssertInput): boolean {
  return action === "external_directory";
}

/**
 * Asserts that the run failed on an external directory denial.
 *
 * @param run -
 * @param options - Denial boundary.
 * @returns
 */
function expectDenied(run: GatedRun, options: { boundary: string }): void {
  expect(run.error).toBeInstanceOf(Error);
  expect((run.error as Error).message).toBe("permission denied by test");
  expect(run.requests).toEqual([
    expect.objectContaining({
      action: "external_directory",
      resources: [`${options.boundary}/*`],
    }),
  ]);
}

/**
 * Lists the requested resources for one action.
 *
 * @param run -
 * @param action -
 * @returns
 */
const resourceList = (run: GatedRun, action: string): string[] =>
  run.requests.flatMap((request: PermissionAssertInput) : string[] => request.action === action ? [...request.resources] : []);

/**
 * Creates a sandbox and an outside tree with a fixture file.
 *
 * @param prefix - Temporary directory prefix.
 * @returns
 */
async function setup(prefix: string = "fs-sec"): Promise<Fixture> {
  const outside: string = await makeRoot(`${prefix}-outside-`);
  const { root, sb } = await makeSandbox(`${prefix}-root-`);
  runtimeRoots().push(outside);
  const external: string = path.join(outside, "target.txt");
  await fs.writeFile(external, "external");
  await fs.chmod(external, 0o640);
  const tree: string = path.join(outside, "tree");
  await fs.mkdir(path.join(tree, "sub"), { recursive: true });
  await fs.writeFile(path.join(tree, "sub/file"), "x");
  return { root, outside, external, tree, sb };
}

/**
 * Runs a tool, denying external access when a boundary is given.
 *
 * @param spec - Tool under test.
 * @param raw - Raw tool input.
 * @param fixture - Test fixture.
 * @param boundary - Boundary directory that must be requested and denied.
 * @returns The run.
 */
const runWithBoundary = async <I>(spec: ToolSpec<I>, raw: unknown, fixture: Fixture, boundary?: string): Promise<GatedRun> => {
  const run: GatedRun = await runGated(spec, raw, fixture.sb, boundary === undefined ? undefined : denyExternal);
  if (boundary === undefined) expect(run.error).toBeUndefined();
  else expectDenied(run, { boundary });
  return run;
};

/**
 * Creates a symlink inside the sandbox root.
 *
 * @param fixture - Test fixture.
 * @param name - Link path relative to the root.
 * @param target - Link target, external by default.
 */
async function linkAt(fixture: Fixture, name: string, target: string = fixture.external): Promise<void> {
  await fs.symlink(target, path.join(fixture.root, name));
}

/**
 * Creates a root-local tree that also contains an external symlink.
 *
 * @param fixture - Test fixture.
 * @returns The absolute tree path.
 */
async function makeTraversalTree(
  { root, external }: Fixture,
): Promise<string> {
  const tree: string = path.join(root, "tree");
  await fs.mkdir(tree);
  await fs.writeFile(path.join(tree, "file"), "x");
  await fs.symlink(external, path.join(tree, "external-link"));
  return tree;
}

/**
 * Reads a permission-masked file mode.
 *
 * @param target - Path to inspect.
 * @returns The mode bits.
 */
const modeOf = async (target: string): Promise<number> => (await fs.stat(target)).mode & 0o777;

/**
 * Exercises a denied and an allowed chmod, checking the mode around both.
 *
 * @param spec - Tool under test.
 * @param denied - Input that must be denied.
 * @param allowed - Input that must succeed.
 * @param fixture - Test fixture.
 * @param boundary - Boundary directory that must be denied.
 * @param target - Path whose mode is checked.
 * @param before - Mode before the mutation.
 * @param after - Mode after the allowed run.
 * @returns The allowed run.
 */
async function expectModeChange<I>(spec: ToolSpec<I>, denied: unknown, allowed: unknown, fixture: Fixture, boundary: string, target: string, before: number, after: number): Promise<GatedRun> {
  await runWithBoundary(spec, denied, fixture, boundary);
  expect(await modeOf(target)).toBe(before);
  const run: GatedRun = await runWithBoundary(spec, allowed, fixture);
  expect(await modeOf(target)).toBe(after);
  return run;
}

/**
 * Exercises denial and creation through a dangling external symlink.
 *
 * @param options - Creation scenario.
 * @returns The allowed run.
 */
async function expectDanglingCreation(options: DanglingOptions): Promise<GatedRun> {
  const { spec, fixture, missing, action, denied, allowed }: DanglingOptions = options;
  await linkAt(fixture, "dangling", missing);
  await runWithBoundary(spec, denied, fixture, fixture.outside);
  expect(await pathExists(missing)).toBe(false);
  const run: GatedRun = await runWithBoundary(spec, allowed, fixture);
  expect(await pathExists(missing)).toBe(true);
  expectResource(run, action, missing);
  return run;
}

/**
 * Exercises a denied and an allowed truncate through an external reference.
 *
 * @param options - Reference truncate scenario.
 * @returns The allowed run.
 */
async function expectReferenceTruncate(
  { fixture, local, before, after }: ReferenceTruncateOptions,
): Promise<GatedRun> {
  await runWithBoundary(truncateTool, { paths: ["local"], reference: "reference" }, fixture, fixture.outside);
  await expectUnchanged(local, before, ["size", "mtimeMs"]);
  const run: GatedRun = await runWithBoundary(truncateTool, { paths: ["local"], reference: "reference" }, fixture);
  expect((await fs.stat(local)).size).toBe(after);
  return run;
}

/**
 * Reads a file's modification time as an ISO string.
 *
 * @param target - Path to inspect.
 * @returns The ISO timestamp.
 */
async function isoMtime(target: string): Promise<string> {
  return (await fs.lstat(target)).mtime.toISOString();
}

/**
 * Asserts that listed fields still match an earlier lstat.
 *
 * @param target - Path to inspect.
 * @param before - Earlier lstat snapshot.
 * @param fields - Fields that must be unchanged.
 */
async function expectUnchanged(target: string, before: Stats, fields: readonly StatField[]): Promise<void> {
  const now: Stats = await fs.lstat(target);
  for (const field of fields) expect(now[field]).toBe(before[field]);
}

/**
 * Asserts that one action requested exactly the given resources.
 *
 * @param run - Recorded run.
 * @param action - Permission action.
 * @param targets - Expected resources.
 */
const expectResources = (run: GatedRun, action: string, targets: readonly string[]): void => {
  expect(resourceList(run, action)).toEqual(expect.arrayContaining([...targets]));
};

/**
 * Asserts that one action requested a resource.
 *
 * @param run - Recorded run.
 * @param action - Permission action.
 * @param target - Expected resource.
 */
function expectResource(run: GatedRun, action: string, target: string): void {
  expect(resourceList(run, action)).toContain(target);
}

/**
 * Asserts that no external directory permission was requested.
 *
 * @param run - Recorded run.
 */
function noExternal(run: GatedRun): void {
  expect(run.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);
}

/**
 * Asserts the single chown call recorded since a mark.
 *
 * @param mark - Chown call count before the run.
 * @param op - Expected chown variant.
 * @param target - Expected path.
 * @param uid - Expected owner.
 * @param gid - Expected group.
 */
function expectChownCall(mark: number, op: "chown" | "lchown", target: string, uid: number, gid: number): void {
  expect(chownCallsSince(mark)).toEqual([{ op, path: target, uid, gid }]);
}

type MutationCase = readonly [name: string, run: (fixture: Fixture) => Promise<void>];

const MUTATION_CASES: readonly MutationCase[] = [
  ["gates chmod on the real external target", async (fixture: Fixture) : Promise<void> => {
    await linkAt(fixture, "link");
    const run: GatedRun = await expectModeChange(chmodTool, { paths: ["link"], mode: "600" }, { paths: ["link"], mode: "600" }, fixture, fixture.outside, fixture.external, await modeOf(fixture.external), 0o600);
    expectResource(run, "fs_chmod", fixture.external);
    expect((await fs.lstat(path.join(fixture.root, "link"))).isSymbolicLink()).toBe(true);
  }],
  ["follows an in-root chmod symlink without an external gate", async (fixture: Fixture) : Promise<void> => {
    const target: string = path.join(fixture.root, "target");
    await fs.writeFile(target, "x");
    await fs.chmod(target, 0o640);
    await linkAt(fixture, "in-link", target);
    const run: GatedRun = await runWithBoundary(chmodTool, { paths: ["in-link"], mode: "600" }, fixture);
    expect(await modeOf(target)).toBe(0o600);
    noExternal(run);
    expectResource(run, "fs_chmod", "target");
  }],
  ["never follows traversal symlinks in recursive chmod", async (fixture: Fixture) : Promise<void> => {
    const tree: string = await makeTraversalTree(fixture);
    const run: GatedRun = await runWithBoundary(chmodTool, { paths: ["tree"], mode: "700", recursive: true }, fixture);
    expect(await modeOf(tree)).toBe(0o700);
    expect(await modeOf(path.join(tree, "file"))).toBe(0o700);
    expect(await modeOf(fixture.external)).toBe(0o640);
    noExternal(run);
    await fs.unlink(path.join(tree, "external-link"));
    const noFollowInput = { paths: ["tree"], mode: "755", recursive: true, noDereference: true };
    await runWithBoundary(chmodTool, noFollowInput, fixture);
    expect(await modeOf(path.join(tree, "file"))).toBe(0o755);
  }],
  ["gates chmod references before reading them", async (fixture: Fixture) : Promise<void> => {
    await fs.chmod(fixture.external, 0o600);
    const local: string = path.join(fixture.root, "local");
    await fs.writeFile(local, "x");
    await fs.chmod(local, 0o640);
    await linkAt(fixture, "reference");
    const run: GatedRun = await expectModeChange(chmodTool, { paths: ["local"], reference: "reference" }, { paths: ["local"], reference: "reference" }, fixture, fixture.outside, local, await modeOf(local), 0o600);
    expectResources(run, "fs_chmod", [fixture.external, "local"]);
  }],
  ["gates chown on the real external target", async (fixture: Fixture) : Promise<void> => {
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(fixture.external);
    await linkAt(fixture, "link");
    const deniedMark: number = chownMark();
    await runWithBoundary(chownTool, { paths: ["link"], uid }, fixture, fixture.outside);
    expect(chownCallsSince(deniedMark)).toEqual([]);
    await expectUnchanged(fixture.external, before, ["uid", "gid"]);
    const allowedMark: number = chownMark();
    const run: GatedRun = await runWithBoundary(chownTool, { paths: ["link"], uid }, fixture);
    expect(run.result?.metadata).toMatchObject({ changed: 1 });
    expectResource(run, "fs_chown", fixture.external);
    expectChownCall(allowedMark, "chown", fixture.external, uid, before.gid);
    expect((await fs.lstat(fixture.external)).uid).toBe(uid);
  }],
  ["keeps external provenance through recursive chown", async (fixture: Fixture) : Promise<void> => {
    await linkAt(fixture, "alias", fixture.tree);
    const uid: number = process.getuid?.() ?? 0;
    const treeBefore: Stats = await fs.lstat(fixture.tree);
    const subBefore: Stats = await fs.lstat(path.join(fixture.tree, "sub"));
    const fileBefore: Stats = await fs.lstat(path.join(fixture.tree, "sub/file"));
    const deniedMark: number = chownMark();
    await runWithBoundary(chownTool, { paths: ["alias"], uid, recursive: true }, fixture, fixture.tree);
    expect(chownCallsSince(deniedMark)).toEqual([]);
    await expectUnchanged(fixture.tree, treeBefore, ["uid", "gid"]);
    await expectUnchanged(path.join(fixture.tree, "sub"), subBefore, ["uid", "gid"]);
    await expectUnchanged(path.join(fixture.tree, "sub/file"), fileBefore, ["uid", "gid"]);
    const allowedMark: number = chownMark();
    const run: GatedRun = await runWithBoundary(chownTool, { paths: ["alias"], uid, recursive: true }, fixture);
    const resources: string[] = resourceList(run, "fs_chown");
    expect(resources).toEqual(expect.arrayContaining([fixture.tree, path.join(fixture.tree, "sub"), path.join(fixture.tree, "sub/file")]));
    for (const resource of resources) expect(resource.startsWith("/")).toBe(true);
    const calls: ChownCall[] = chownCallsSince(allowedMark);
    expect(calls.every((call: ChownCall) : boolean => call.op === "chown")).toBe(true);
    expect(calls.map((call: ChownCall) : string => call.path).sort()).toEqual([fixture.tree, path.join(fixture.tree, "sub"), path.join(fixture.tree, "sub/file")].sort());
  }],
  ["does not follow traversal symlinks in recursive chown", async (fixture: Fixture) : Promise<void> => {
    const tree: string = await makeTraversalTree(fixture);
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(fixture.external);
    const followMark: number = chownMark();
    const run: GatedRun = await runWithBoundary(chownTool, { paths: ["tree"], uid, recursive: true }, fixture);
    expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
    noExternal(run);
    const followCalls: ChownCall[] = chownCallsSince(followMark);
    expect(followCalls.length).toBe(2);
    expect(followCalls.some((call: ChownCall) : boolean => call.path === fixture.external)).toBe(false);
    const noFollowMark: number = chownMark();
    await runWithBoundary(chownTool, { paths: ["tree"], uid, recursive: true, noDereference: true }, fixture);
    expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
    expect((await fs.lstat(path.join(tree, "external-link"))).isSymbolicLink()).toBe(true);
    const noFollowCalls: ChownCall[] = chownCallsSince(noFollowMark);
    expect(noFollowCalls.every((call: ChownCall) : boolean => call.op === "lchown")).toBe(true);
    expect(noFollowCalls.map((call: ChownCall) : string => call.path)).toContain(path.join(tree, "external-link"));
    expect(noFollowCalls.some((call: ChownCall) : boolean => call.path === fixture.external)).toBe(false);
  }],
  ["gates truncate on the real external target", async (fixture: Fixture) : Promise<void> => {
    await linkAt(fixture, "link");
    const before: Stats = await fs.stat(fixture.external);
    await runWithBoundary(truncateTool, { paths: ["link"], size: "0" }, fixture, fixture.outside);
    await expectUnchanged(fixture.external, before, ["size", "mtimeMs"]);
    const run: GatedRun = await runWithBoundary(truncateTool, { paths: ["link"], size: "3" }, fixture);
    expect((await fs.stat(fixture.external)).size).toBe(3);
    expectResource(run, "fs_truncate", fixture.external);
  }],
  ["gates creation through a dangling external symlink", async (fixture: Fixture) : Promise<void> => {
    const missing: string = path.join(fixture.outside, "created.txt");
    await expectDanglingCreation({ spec: truncateTool, fixture, missing, action: "fs_truncate", denied: { paths: ["dangling"], size: "2" }, allowed: { paths: ["dangling"], size: "2" } });
    expect((await fs.stat(missing)).size).toBe(2);
  }],
  ["resolves in-root dangling symlinks and rejects link cycles", async (fixture: Fixture) : Promise<void> => {
    const target: string = path.join(fixture.root, "created");
    await linkAt(fixture, "dangling", target);
    const created: GatedRun = await runWithBoundary(truncateTool, { paths: ["dangling"], size: "1" }, fixture);
    expect((await fs.stat(target)).size).toBe(1);
    noExternal(created);
    await fs.symlink("cycle2", path.join(fixture.root, "cycle1"));
    await fs.symlink("cycle1", path.join(fixture.root, "cycle2"));
    const cycle: GatedRun = await runGated(truncateTool, { paths: ["cycle1"], size: "1" }, fixture.sb);
    expect(cycle.error).toMatchObject({ code: "io" });
  }],
  ["gates truncate references before reading their size", async (fixture: Fixture) : Promise<void> => {
    const local: string = path.join(fixture.root, "local");
    await fs.writeFile(local, "1234");
    await linkAt(fixture, "reference");
    const before: Stats = await fs.lstat(local);
    const run: GatedRun = await expectReferenceTruncate({ fixture, local, before, after: 8 });
    expectResources(run, "fs_truncate", [fixture.external, "local"]);
  }],
  ["gates touch on the real external target", async (fixture: Fixture) : Promise<void> => {
    await linkAt(fixture, "link");
    const before: Stats = await fs.lstat(fixture.external);
    await runWithBoundary(touchTool, { paths: ["link"] }, fixture, fixture.outside);
    await expectUnchanged(fixture.external, before, ["atimeMs", "mtimeMs"]);
    const run: GatedRun = await runWithBoundary(touchTool, { paths: ["link"], date: "@1000000000" }, fixture);
    expect(await isoMtime(fixture.external)).toBe("2001-09-09T01:46:40.000Z");
    expectResource(run, "fs_touch", fixture.external);
  }],
  ["gates touch creation through a dangling external symlink", async (fixture: Fixture) : Promise<void> => {
    await expectDanglingCreation({ spec: touchTool, fixture, missing: path.join(fixture.outside, "touched.txt"), action: "fs_touch", denied: { paths: ["dangling"] }, allowed: { paths: ["dangling"] } });
  }],
  ["follows an in-root touch symlink and gates touch references", async (fixture: Fixture) : Promise<void> => {
    const target: string = path.join(fixture.root, "target");
    await fs.writeFile(target, "x");
    const old: Date = new Date("2020-01-02T03:04:05Z");
    await fs.utimes(target, old, old);
    await linkAt(fixture, "in-link", target);
    const followed: GatedRun = await runWithBoundary(touchTool, { paths: ["in-link"], date: "@1000000000" }, fixture);
    expect(await isoMtime(target)).toBe("2001-09-09T01:46:40.000Z");
    noExternal(followed);
    expectResource(followed, "fs_touch", "target");
    await fs.utimes(target, old, old);
    const referenceTime: Date = new Date("2019-05-06T07:08:09Z");
    await fs.utimes(fixture.external, referenceTime, referenceTime);
    await linkAt(fixture, "reference");
    await runWithBoundary(touchTool, { paths: ["target"], reference: "reference" }, fixture, fixture.outside);
    expect(await isoMtime(target)).toBe(old.toISOString());
    await runWithBoundary(touchTool, { paths: ["target"], reference: "reference" }, fixture);
    expect(await isoMtime(target)).toBe(referenceTime.toISOString());
  }],
  ["resolves parent symlinks for noDereference mutations", async (fixture: Fixture) : Promise<void> => {
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(fixture.external);
    await linkAt(fixture, "aliasdir", fixture.outside);
    const chmodAllowed: GatedRun = await expectModeChange(chmodTool, { paths: ["aliasdir/target.txt"], mode: "600", noDereference: true }, { paths: ["aliasdir/target.txt"], mode: "600", noDereference: true }, fixture, fixture.outside, fixture.external, before.mode & 0o777, 0o600);
    expectResource(chmodAllowed, "fs_chmod", fixture.external);
    const chownDeniedMark: number = chownMark();
    await runWithBoundary(chownTool, { paths: ["aliasdir/target.txt"], uid, noDereference: true }, fixture, fixture.outside);
    expect(chownCallsSince(chownDeniedMark)).toEqual([]);
    await expectUnchanged(fixture.external, before, ["uid", "gid"]);
    const chownAllowedMark: number = chownMark();
    const chownAllowed: GatedRun = await runWithBoundary(chownTool, { paths: ["aliasdir/target.txt"], uid, noDereference: true }, fixture);
    expectResource(chownAllowed, "fs_chown", fixture.external);
    expectChownCall(chownAllowedMark, "lchown", fixture.external, uid, before.gid);
    const link: string = path.join(fixture.outside, "link");
    await fs.symlink(fixture.external, link);
    const linkBefore: Stats = await fs.lstat(link);
    const linkDeniedMark: number = chownMark();
    await runWithBoundary(chownTool, { paths: ["aliasdir/link"], uid, noDereference: true }, fixture, fixture.outside);
    await expectUnchanged(link, linkBefore, ["uid", "gid"]);
    expect(chownCallsSince(linkDeniedMark)).toEqual([]);
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    const linkAllowedMark: number = chownMark();
    const linkAllowed: GatedRun = await runWithBoundary(chownTool, { paths: ["aliasdir/link"], uid, noDereference: true }, fixture);
    expectResource(linkAllowed, "fs_chown", link);
    expectChownCall(linkAllowedMark, "lchown", link, uid, linkBefore.gid);
    expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
    expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
    const targetMode: number = await modeOf(fixture.external);
    const linkChmod: GatedRun = await runGated(chmodTool, { paths: ["aliasdir/link"], mode: "640", noDereference: true }, fixture.sb);
    expect(linkChmod.error).toMatchObject({ code: "unsupported" });
    expect(await modeOf(fixture.external)).toBe(targetMode);
  }],
  ["gates noDereference touch and truncate through a parent symlink", async (fixture: Fixture) : Promise<void> => {
    const touchBefore: Stats = await fs.lstat(fixture.external);
    await linkAt(fixture, "aliasdir", fixture.outside);
    const touchDenied: GatedRun = await runWithBoundary(touchTool, { paths: ["aliasdir/target.txt"], noDereference: true }, fixture, fixture.outside);
    expect(touchDenied.requests[0]?.resources).toEqual([`${fixture.outside}/*`]);
    await expectUnchanged(fixture.external, touchBefore, ["atimeMs", "mtimeMs"]);
    const truncateBefore: Stats = await fs.lstat(fixture.external);
    const truncateDenied: GatedRun = await runWithBoundary(truncateTool, { paths: ["aliasdir/target.txt"], size: "0", noDereference: true }, fixture, fixture.outside);
    expect(truncateDenied.requests[0]?.resources).toEqual([`${fixture.outside}/*`]);
    await expectUnchanged(fixture.external, truncateBefore, ["size", "mode", "mtimeMs"]);
    expect(await fs.readFile(fixture.external, "utf8")).toBe("external");
  }],
  ["refuses chown on the sandbox root before permission or mutation", async (fixture: Fixture) : Promise<void> => {
    const uid: number = process.getuid?.() ?? 0;
    const before: Stats = await fs.lstat(fixture.root);
    const mark: number = chownMark();
    const run: GatedRun = await runGated(chownTool, { paths: ["."], uid }, fixture.sb);
    expect(run.error).toMatchObject({ code: "outside" });
    expect(run.requests).toHaveLength(0);
    expect(chownCallsSince(mark)).toEqual([]);
    expect((await fs.lstat(fixture.root)).uid).toBe(before.uid);
  }],
  ["uses directory targets and conservative reference boundaries", async (fixture: Fixture) : Promise<void> => {
    await linkAt(fixture, "alias", fixture.tree);
    const local: string = path.join(fixture.root, "local");
    await fs.writeFile(local, "1234");
    await fs.chmod(local, 0o640);
    const chmodAllowed: GatedRun = await expectModeChange(chmodTool, { paths: ["alias"], mode: "750" }, { paths: ["alias"], mode: "750" }, fixture, fixture.tree, fixture.tree, await modeOf(fixture.tree), 0o750);
    expectResource(chmodAllowed, "fs_chmod", fixture.tree);
    await linkAt(fixture, "reference", fixture.tree);
    await expectModeChange(chmodTool, { paths: ["local"], reference: "reference" }, { paths: ["local"], reference: "reference" }, fixture, fixture.outside, local, await modeOf(local), 0o750);
    const treeBefore: Stats = await fs.lstat(fixture.tree);
    await runWithBoundary(truncateTool, { paths: ["alias"], size: "1" }, fixture, fixture.tree);
    await expectUnchanged(fixture.tree, treeBefore, ["mode", "size"]);
    const treeSize: number = (await fs.lstat(fixture.tree)).size;
    const localBefore: Stats = await fs.lstat(local);
    await expectReferenceTruncate({ fixture, local, before: localBefore, after: treeSize });
    const touchBefore: Stats = await fs.lstat(fixture.tree);
    await runWithBoundary(touchTool, { paths: ["alias"] }, fixture, fixture.tree);
    await expectUnchanged(fixture.tree, touchBefore, ["mtimeMs", "atimeMs"]);
    const treeTime: Date = new Date("2018-04-03T02:01:00Z");
    await fs.utimes(fixture.tree, treeTime, treeTime);
    const localTime: string = await isoMtime(local);
    await runWithBoundary(touchTool, { paths: ["local"], reference: "reference" }, fixture, fixture.outside);
    expect(await isoMtime(local)).toBe(localTime);
    await runWithBoundary(touchTool, { paths: ["local"], reference: "reference" }, fixture);
    expect(await isoMtime(local)).toBe(treeTime.toISOString());
  }],
];

/**
 * Resolves the sandbox root through the create path.
 */
async function resolvesSandboxRoot(): Promise<void> {
  const { root, sb }: Fixture = await setup();
  const resolved: ResolvedTarget = await sb.resolveForCreate(".");
  expect(resolved).toEqual({
    full: sb.root,
    outside: false,
    requested: ".",
    realAncestor: sb.root,
  });
  expect(sb.root).toBe(await fs.realpath(root));
}

describe("sandbox root resolution", () : void => {
  it('returns the sandbox root for resolveForCreate(".")', resolvesSandboxRoot);
});

/**
 * Runs one mutation case against a fresh fixture.
 *
 * @param run - Case body.
 */
async function withFixture(run: (fixture: Fixture) => Promise<void>): Promise<void> {
  await run(await setup());
}

describe("final symlink mutation gating", () : void => {
  for (const [name, run] of MUTATION_CASES) {
    it(name, () : Promise<void> => withFixture(run));
  }
});
