import { aroundEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { preserve } from "../../src/core/fsutil.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { cpTool } from "../../src/tools/cp.js";
import { mktempTool } from "../../src/tools/mktemp.js";
import { mvTool } from "../../src/tools/mv.js";
import { type AnySpec, type CaseContext, defineToolCases, toolCase, type ToolCase } from "../cases.js";
import { makeRoot, pathExists, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

interface CopyState {
  active: number;
  max: number;
  calls: number;
  yield: boolean;
  renameError: boolean;
  beforeRename: null | ((source: string, destination: string) => Promise<void> | void);
}

interface MutationRuntime extends Runtime {
  copyState: CopyState;
}

/**
 * Returns the current test's copy instrumentation.
 *
 * @returns
 */
function mutationState(): CopyState {
  const runtime: MutationRuntime = getRuntime() as MutationRuntime;
  return runtime.copyState;
}

/**
 * Wraps copyFile with the shared instrumentation.
 *
 * @param target -
 * @returns
 */
function instrumentCopyFile(target: typeof fs): (...args: Parameters<typeof fs.copyFile>) => Promise<void> {
  return async (...args: Parameters<typeof fs.copyFile>) : Promise<void> => {
    mutationState().active++;
    mutationState().max = Math.max(mutationState().max, mutationState().active);
    mutationState().calls++;
    if (mutationState().yield) await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Immediate => setImmediate(resolve));
    try {
      await target.copyFile(...args);
    } finally {
      mutationState().active--;
    }
  };
}

/**
 * Installs the mutation runtime for one test.
 *
 * @param runTest -
 */
async function installMutationRuntime(runTest: () => Promise<void>): Promise<void> {
  const base: Runtime = getRuntime();
  const copyState: CopyState = {
    active: 0,
    max: 0,
    calls: 0,
    yield: false,
    renameError: false,
    beforeRename: null,
  };
  const wrapped: typeof fs = new Proxy(base.fs, {
    get: (target: typeof fs, property: string | symbol): unknown => {
      if (property === "copyFile") return instrumentCopyFile(target);
      if (property !== "rename") return Reflect.get(target, property);
      return async (...args: Parameters<typeof fs.rename>) : Promise<void> => {
        const beforeRename = mutationState().beforeRename;
        if (beforeRename !== null) {
          await beforeRename(String(args[0]), String(args[1]));
        }
        if (mutationState().renameError) {
          throw Object.assign(new Error("EXDEV"), { code: "EXDEV" });
        }
        await target.rename(...args);
      };
    },
  });
  await withRuntime(
    {
      ...base,
      randomBytes: (size: number): Buffer => Buffer.alloc(size),
      copyState,
      fs: wrapped,
    } as MutationRuntime,
    runTest,
  );
}

aroundEach(installMutationRuntime);

/**
 * Resets the copy instrumentation for one measured run.
 *
 * @param yieldCopies - Whether copy calls should yield before completing.
 */
function resetInstrumentation(yieldCopies: boolean): void {
  const state: CopyState = mutationState();
  state.active = 0;
  state.max = 0;
  state.calls = 0;
  state.yield = yieldCopies;
}

interface MutationContext extends CaseContext {
  readonly outside: string;
}

/**
 * Creates a sandbox and a directory outside it.
 *
 * @returns
 */
const setup = async (): Promise<MutationContext> => {
  const root: string = await makeRoot();
  const outside: string = `${root}-outside`;
  runtimeRoots().push(root);
  await fs.mkdir(outside);
  runtimeRoots().push(outside);
  return {
    root,
    outside,
    sb: await Sandbox.create(root),
  };
};

/** One scenario: title, name, body, and optional timeout. */
type MutationScenario = readonly [title: string, name: string, run: (context: MutationContext) => Promise<void>, timeout?: number];

/**
 * Registers a flat scenario list, grouped by title.
 *
 * @param scenarios - Scenario tuples in display order.
 */
function describeScenarios(scenarios: readonly MutationScenario[]): void {
  for (const title of new Set(scenarios.map(([group]: MutationScenario) : string => group))) {
    describe(title, () : void => {
      for (const [, name, run, timeout] of scenarios.filter(([group]: MutationScenario) : boolean => group === title)) {
        it(name, async () : Promise<void> => {
          await run(await setup());
        }, timeout);
      }
    });
  }
}

/** One table group: either success rows, rejection rows, or both. */
interface TableGroup {
  readonly title: string;
  readonly cases?: readonly ToolCase[];
  readonly rejects?: readonly RejectRow[];
}

/**
 * Registers table groups, one describe per populated table.
 *
 * @param groups - Table groups.
 */
function defineTableGroups(groups: readonly TableGroup[]): void {
  for (const group of groups) {
    if (group.cases !== undefined) defineToolCases(group.title, setup, group.cases);
    if (group.rejects !== undefined) defineRejects(group.title, group.rejects);
  }
}

/**
 * Returns the outside directory paired with a sandbox root.
 *
 * @param root -
 * @returns
 */
function outsideOf(root: string): string {
  return `${root}-outside`;
}

/**
 * Builds a per-process unique fixture name.
 *
 * @param label -
 * @returns
 */
function unique(label: string): string {
  return `${label}-${process.pid}-${Math.random().toString(36).slice(2)}`;
}

/** A fixture entry: file content, a directory, or a link to another entry. */
type FixtureValue = string | null | { readonly symlink: string } | { readonly hardlink: string };

/**
 * Creates fixture entries below a root.
 *
 * @param root -
 * @param entries -
 * @returns
 */
async function seed(root: string, entries: Readonly<Record<string, FixtureValue>>): Promise<void> {
  for (const [name, value] of Object.entries(entries)) {
    const target: string = path.join(root, name);
    if (value === null) await fs.mkdir(target, { recursive: true });
    else if (typeof value === "string") await fs.writeFile(target, value);
    else if ("symlink" in value) await fs.symlink(value.symlink, target);
    else await fs.link(path.join(root, value.hardlink), target);
  }
}

/**
 * Reads a file below a directory.
 *
 * @param root -
 * @param name -
 * @returns
 */
const read = async (root: string, name: string): Promise<string> => {
  const target: string = path.join(root, name);
  return fs.readFile(target, "utf8");
};

/**
 * Classifies a path below a root by its link status.
 *
 * @param root -
 * @param name -
 * @returns
 */
async function kindOf(root: string, name: string): Promise<"file" | "symlink" | "other"> {
  const stats = await fs.lstat(path.join(root, name));
  if (stats.isFile()) return "file";
  return stats.isSymbolicLink() ? "symlink" : "other";
}

/**
 * Returns the permission bits of a path below a root.
 *
 * @param root -
 * @param name -
 * @returns
 */
async function modeOf(root: string, name: string): Promise<number> {
  return (await fs.stat(path.join(root, name))).mode & 0o777;
}

/**
 * Asserts that a recorded permission request was made.
 *
 * @param result -
 * @param action -
 * @param resources -
 */
function expectRequested<I>(result: RunSpecResult<I>, action: string, resources: readonly unknown[]): void {
  expect(result.requests).toContainEqual(expect.objectContaining({ action, resources }));
}

/**
 * Asserts that a tool run is rejected by the mocked permission gate.
 *
 * @param sb -
 * @param spec -
 * @param input -
 */
async function expectDenied(sb: Sandbox, spec: AnySpec, input: unknown): Promise<void> {
  await expect(runSpec(spec, input, sb, { deny: true })).rejects.toThrow("permission denied by test");
}

/**
 * Asserts that mktemp rejects an escaping or invalid input.
 *
 * @param sb -
 * @param input -
 */
async function expectInvalid(sb: Sandbox, input: unknown): Promise<void> {
  await expect(runMktemp(sb, input)).rejects.toMatchObject({ code: "invalid" });
}

/**
 * Verifies that files below a root kept their content.
 *
 * @param entries -
 * @returns
 */
function sameContents(entries: Readonly<Record<string, string>>): (context: MutationContext) => Promise<void> {
  return async ({ root }: MutationContext): Promise<void> => {
    for (const [name, content] of Object.entries(entries)) expect(await read(root, name)).toBe(content);
  };
}

/**
 * Verifies a symlink target below the sandbox root.
 *
 * @param name -
 * @param target -
 * @returns
 */
function symlinkTarget(name: string, target: string): (context: MutationContext) => Promise<void> {
  return async ({ root }: MutationContext): Promise<void> => {
    expect(await fs.readlink(path.join(root, name))).toBe(target);
  };
}

/** Verifies a kept referent and its untouched symlink. */
async function intactReferent({ root }: MutationContext): Promise<void> {
  expect(await read(root, "target")).toBe("keep");
  expect(await kindOf(root, "target")).toBe("file");
  expect(await kindOf(root, "link")).toBe("symlink");
}

/**
 * Verifies that the outside victim and the inside source both survived.
 *
 * @param context -
 * @returns
 */
const victimSurvives = async ({ root, outside }: MutationContext): Promise<void> => {
  expect([await read(outside, "victim"), await read(root, "src/a")]).toEqual(["outside", "inside"]);
};

interface RejectRow {
  readonly name: string;
  readonly spec: AnySpec;
  readonly input: unknown;
  readonly code?: string;
  readonly throws?: string;
  readonly contains?: string;
  readonly before?: (context: MutationContext) => void | Promise<void>;
  readonly options?: RunSpecOptions;
  readonly verify: (context: MutationContext) => void | Promise<void>;
}

/**
 * Registers one rejecting case per row against the mutation fixture.
 *
 * @param title - Describe title.
 * @param rows - Rejection table.
 */
function defineRejects(title: string, rows: readonly RejectRow[]): void {
  describe(title, () : void => {
    rows.forEach((row: RejectRow) : void => {
      it(row.name, async () : Promise<void> => {
        await runReject(row);
      });
    });
  });
}

/**
 * Runs one rejecting row and applies its expectations.
 *
 * @param row - Rejection table row.
 * @returns Resolves after the row's assertions pass.
 */
const runReject = async (row: RejectRow): Promise<void> => {
  const context: MutationContext = await setup();
  if (row.before !== undefined) await row.before(context);
  const pending: Promise<RunSpecResult<never>> = runSpec(row.spec, row.input, context.sb, row.options ?? {});
  if (row.throws !== undefined) {
    await expect(pending).rejects.toThrow(row.throws);
  } else {
    const error: unknown = await pending.catch((value: unknown) : unknown => value);
    expect(error).toMatchObject({ code: row.code });
    if (row.contains !== undefined) expect((error as Error).message).toContain(row.contains);
  }
  await row.verify(context);
};

defineTableGroups([
  { title: "cp destination hardening", cases: [
    toolCase("follows an internal destination symlink without replacing the link", cpTool, { sources: ["src"], destination: "link" }, { before: ({ root }) => seed(root, { src: "new", target: "old", link: { symlink: "target" }, "real-dir": null, "dir-link": { symlink: "real-dir" } }), file: { path: "target", content: "new" }, check: async (_result, { root, sb }) => { expect(await kindOf(root, "link")).toBe("symlink"); expect(await fs.readlink(path.join(root, "link"))).toBe("target"); await runSpec(cpTool, { sources: ["src"], destination: "dir-link" }, sb); expect(await read(root, "real-dir/src")).toBe("new"); } }),
    toolCase("skips an existing destination with archive noClobber", cpTool, { sources: ["link"], destination: "existing", archive: true, noClobber: true }, { before: ({ root }) => seed(root, { target: "target", existing: "keep", link: { symlink: "target" } }), metadata: { copied: 0 }, file: { path: "existing", content: "keep" }, check: async (_result, { root }) => { expect(await kindOf(root, "existing")).toBe("file"); } }),
    toolCase("replaces an internal destination symlink without touching its outside referent", cpTool, { sources: ["link"], destination: "link2", archive: true }, { before: async ({ root }) => { await fs.writeFile(path.join(outsideOf(root), "victim"), "victim"); await seed(root, { target: "target", link: { symlink: "target" }, link2: { symlink: path.join(outsideOf(root), "victim") } }); }, file: { path: "target", content: "target" }, link: { path: "link2", target: "target" }, check: async (_result, { root }) => { expect(await read(outsideOf(root), "victim")).toBe("victim"); } }),
    toolCase("still creates a missing destination under noClobber", cpTool, { sources: ["src"], destination: "new", noClobber: true }, { before: ({ root }) => seed(root, { src: "src" }), file: { path: "new", content: "src" } }),
    toolCase("copies a dangling archived symlink without a referent check", cpTool, { sources: ["dangling"], destination: "copy", archive: true }, { before: ({ root }) => seed(root, { dangling: { symlink: "missing-target" } }), link: { path: "copy", target: "missing-target" }, check: async (_result, { root }) => { expect(await kindOf(root, "dangling")).toBe("symlink"); } }),
    toolCase("does not create a noClobber destination's dangling symlink referent", cpTool, { sources: ["src"], destination: "dangling", noClobber: true }, { before: ({ root }) => seed(root, { src: "src", dangling: { symlink: path.join(outsideOf(root), "created.txt") } }), metadata: { copied: 0 }, check: async (_result, { root }) => { expect(await pathExists(path.join(outsideOf(root), "created.txt"))).toBe(false); expect(await kindOf(root, "dangling")).toBe("symlink"); } }),
    toolCase("gates and writes a dangling destination symlink target outside", cpTool, { sources: ["src"], destination: "dangling" }, { before: async ({ root, sb }) => { await seed(root, { src: "made", dangling: { symlink: path.join(outsideOf(root), "created.txt") } }); await expectDenied(sb, cpTool, { sources: ["src"], destination: "dangling" }); expect(await pathExists(path.join(outsideOf(root), "created.txt"))).toBe(false); }, check: async (result, { root }) => { const outside: string = outsideOf(root); const target: string = path.join(outside, "created.txt"); expect(await read(outside, "created.txt")).toBe("made"); expect(await kindOf(root, "dangling")).toBe("symlink"); expectRequested(result, "external_directory", [`${outside}/*`]); expect(result.requests.some((request: { action: string; resources: readonly string[] }) : boolean => request.action === "fs_cp" && request.resources.includes(target))).toBe(true); } }),
  ] },
  { title: "mv destination hardening", cases: [
    toolCase("moves a dangling symlink without a referent check", mvTool, { sources: ["dangling"], destination: "moved" }, { before: ({ root }) => seed(root, { dangling: { symlink: "missing-target" } }), link: { path: "moved", target: "missing-target" }, exists: [{ path: "dangling", value: false }] }),
    toolCase("still replaces an existing file with force", mvTool, { sources: ["a"], destination: "b", force: true }, { before: ({ root }) => seed(root, { a: "a", b: "b" }), exists: [{ path: "a", value: false }], file: { path: "b", content: "a" } }),
    toolCase("completes a mocked cross-device move onto a regular destination", mvTool, { sources: ["source"], destination: "dest" }, { before: async ({ root }) => { mutationState().renameError = true; await seed(root, { source: "new", dest: "old" }); }, exists: [{ path: "source", value: false }], file: { path: "dest", content: "new" } }),
  ] },
  { title: "cp destination hardening", rejects: [
    { name: "fails closed on an existing symlink inside a recursive destination", spec: cpTool, input: { sources: ["src"], destination: "dest", recursive: true }, code: "invalid", before: async ({ root, outside }) => { await fs.chmod(outside, 0o750); await fs.writeFile(path.join(outside, "victim"), "outside"); await fs.chmod(path.join(outside, "victim"), 0o640); await seed(root, { "dest/src": null, "dest/src/sub": { symlink: outside }, "src/sub": null, "src/sub/file": "inside" }); }, verify: async ({ root, outside }) => { expect(await read(outside, "victim")).toBe("outside"); expect(await modeOf(outside, "victim")).toBe(0o640); expect(await modeOf(outside, "")).toBe(0o750); expect(await pathExists(path.join(outside, "file"))).toBe(false); expect(await read(root, "src/sub/file")).toBe("inside"); } },
    { name: "fails closed on an existing file symlink inside a recursive destination", spec: cpTool, input: { sources: ["src"], destination: "dest", recursive: true }, code: "invalid", before: async ({ root, outside }) => { await fs.writeFile(path.join(outside, "victim"), "outside"); await seed(root, { "dest/src": null, "dest/src/a": { symlink: path.join(outside, "victim") }, src: null, "src/a": "inside" }); }, verify: victimSurvives },
    { name: "rejects a hard-link alias nested inside a recursive destination", spec: cpTool, input: { sources: ["src"], destination: "dest", recursive: true }, code: "invalid", before: ({ root }) => seed(root, { src: null, "src/a": "safe", "dest/src": null, "dest/src/a": { hardlink: "src/a" } }), verify: sameContents({ "src/a": "safe", "dest/src/a": "safe" }) },
    { name: "rejects an archived symlink copied onto itself", spec: cpTool, input: { sources: ["link"], destination: "link", archive: true }, code: "invalid", before: ({ root }) => seed(root, { target: "target", link: { symlink: "target" } }), verify: symlinkTarget("link", "target") },
    { name: "rejects copying an archived symlink onto its referent", spec: cpTool, input: { sources: ["link"], destination: "target", archive: true }, code: "invalid", before: ({ root }) => seed(root, { target: "keep", link: { symlink: "target" } }), verify: intactReferent },
    { name: "denies an outside target reached through a destination symlink", spec: cpTool, input: { sources: ["src"], destination: "link" }, options: { deny: true }, throws: "permission denied by test", before: async ({ root, outside }) => { await fs.writeFile(path.join(outside, "victim"), "original"); await seed(root, { src: "replacement", link: { symlink: path.join(outside, "victim") } }); }, verify: async ({ root, outside }) => { expect(await read(outside, "victim")).toBe("original"); expect(await kindOf(root, "link")).toBe("symlink"); } },
    { name: "rejects a destination symlink loop without writing", spec: cpTool, input: { sources: ["src"], destination: "loop" }, code: "io", before: ({ root }) => seed(root, { src: "src", loop: { symlink: "loop" } }), verify: sameContents({ src: "src" }) },
    { name: "rejects a hard-link alias of the source before writing", spec: cpTool, input: { sources: ["a"], destination: "b" }, code: "invalid", before: ({ root }) => seed(root, { a: "safe", b: { hardlink: "a" } }), verify: sameContents({ a: "safe", b: "safe" }) },
  ] },
  { title: "mv destination hardening", rejects: [
    { name: "rejects moving a symlink onto its referent", spec: mvTool, input: { sources: ["link"], destination: "target" }, code: "invalid", before: ({ root }) => seed(root, { target: "keep", link: { symlink: "target" } }), verify: intactReferent },
    { name: "fails instead of deleting a nonempty destination directory", spec: mvTool, input: { sources: ["source"], destination: "dest", force: true }, code: "not-empty", before: ({ root }) => seed(root, { source: null, "source/inside": "inside", "dest/source": null, "dest/source/keep": "keep" }), verify: sameContents({ "source/inside": "inside", "dest/source/keep": "keep" }) },
    { name: "refuses a cross-device move onto a destination symlink", spec: mvTool, input: { sources: ["source"], destination: "destlink" }, code: "invalid", before: async ({ root, outside }) => { mutationState().renameError = true; await fs.writeFile(path.join(outside, "victim"), "victim"); await seed(root, { source: "source", destlink: { symlink: path.join(outside, "victim") } }); }, verify: async ({ root, outside }) => { expect(await read(root, "source")).toBe("source"); expect(await read(outside, "victim")).toBe("victim"); } },
    { name: "keeps the source when a cross-device noClobber destination appears during the move", spec: mvTool, input: { sources: ["source"], destination: "dest", noClobber: true }, code: "cross-device", before: async ({ root }) => { mutationState().renameError = true; mutationState().beforeRename = async (_source: string, target: string) : Promise<void> => { await fs.writeFile(target, "raced"); }; await seed(root, { source: "source" }); }, verify: sameContents({ source: "source", dest: "raced" }) },
    { name: "keeps a source when a cross-device update skips a nested entry", spec: mvTool, input: { sources: ["src"], destination: "dest", update: true }, code: "cross-device", contains: "partial destination", before: async ({ root }) => { await seed(root, { "src/sub": null, "src/sub/a": "source-a", "src/sub/b": "source-b", "dest/src/sub": null, "dest/src/sub/a": "dest-a" }); const future: Date = new Date(Date.now() + 120_000); await fs.utimes(path.join(root, "dest/src/sub/a"), future, future); await fs.utimes(path.join(root, "src"), future, future); await fs.utimes(path.join(root, "src/sub"), future, future); mutationState().renameError = true; }, verify: sameContents({ "src/sub/a": "source-a", "src/sub/b": "source-b", "dest/src/sub/a": "dest-a" }) },
    { name: "refuses a destination under the source directory before any fallback", spec: mvTool, input: { sources: ["src"], destination: "src/moved" }, code: "invalid", before: async ({ root }) => { mutationState().renameError = true; await seed(root, { src: null, "src/file": "keep" }); }, verify: async ({ root }) => { expect(await read(root, "src/file")).toBe("keep"); expect(await pathExists(path.join(root, "src/moved"))).toBe(false); } },
  ] },
]);

describeScenarios([
  ["cp destination hardening", "overwrites a different inode on another device", async ({ root, sb }) => {
    const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-test-");
    runtimeRoots().push(shm);
    const destination: string = path.join(shm, "dest");
    await seed(root, { src: "new" });
    await fs.writeFile(destination, "old");
    await runSpec(cpTool, { sources: ["src"], destination }, sb);
    expect(await fs.readFile(destination, "utf8")).toBe("new");
  }],
  ["cp destination hardening", "reports every copied file and directory at concurrency 8", async ({ root, sb }) => {
    const expected: number = await makeSyntheticTree(root);
    const copied: RunSpecResult<unknown> = await runSpec(cpTool, { destination: "copy", recursive: true, sources: ["tree"] }, sb, { concurrency: 8 });
    expect(copied.result.metadata.copied).toBe(expected);
    expect(await read(root, "copy/d7/s7/f79")).toBe("x");
  }, 30_000],
  ["cp destination hardening", "bounds active copies across multiple deep sources", async ({ root, sb }) => {
    const sources: string[] = Array.from({ length: 8 }, (_value: unknown, index: number) : string => `src${index}`);
    await Promise.all(sources.map(async (name: string) : Promise<void> => {
      const deep: string = path.join(root, name, "one", "two");
      await fs.mkdir(deep, { recursive: true });
      await Promise.all(Array.from({ length: 8 }, (_value: unknown, index: number) : Promise<void> => fs.writeFile(path.join(deep, `f${index}`), "x")));
    }));
    await fs.mkdir(path.join(root, "dest"));
    resetInstrumentation(true);
    const result: RunSpecResult<unknown> = await runSpec(cpTool, { sources, destination: "dest", recursive: true }, sb, { concurrency: 4 });
    mutationState().yield = false;
    expect(mutationState().calls).toBe(sources.length * 8);
    expect(mutationState().max).toBeLessThanOrEqual(4);
    expect(mutationState().max).toBeGreaterThanOrEqual(2);
    expect(result.result.metadata.copied).toBe(sources.length * 11);
  }],
  ["mv destination hardening", "bounds EXDEV fallback copies with the shared limiter", async ({ root, sb }) => {
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await Promise.all(Array.from({ length: 8 }, (_value: unknown, index: number) : Promise<void> => fs.writeFile(path.join(root, "src/sub", `f${index}`), "x")));
    mutationState().renameError = true;
    resetInstrumentation(true);
    await runSpec(mvTool, { sources: ["src"], destination: "dest" }, sb, { concurrency: 4 });
    mutationState().yield = false;
    expect(await pathExists(path.join(root, "dest/sub/f7"))).toBe(true);
    expect(await pathExists(path.join(root, "src"))).toBe(false);
    expect(mutationState().calls).toBe(8);
    expect(mutationState().max).toBeLessThanOrEqual(4);
    expect(mutationState().max).toBeGreaterThanOrEqual(2);
  }],
  ["preserve hardening", "refuses to preserve metadata through a symlink", async ({ root, outside }) => {
    const victim: string = path.join(outside, "victim");
    await seed(root, { link: { symlink: victim } });
    await fs.writeFile(victim, "victim");
    await fs.chmod(victim, 0o640);
    await expect(preserve(path.join(root, "link"), await fs.stat(victim))).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
    expect(await modeOf(outside, "victim")).toBe(0o640);
  }],
  ["mktemp hardening", "resolves a relative tmpdir inside the sandbox", async ({ root, sb }) => {
    const name: string = unique("mktemp-relative");
    const cwdCandidate: string = path.resolve(name);
    expect(await pathExists(cwdCandidate)).toBe(false);
    const result: RunSpecResult<unknown> = await runMktemp(sb, { tmpdir: name, template: "f.XXX" });
    const created: string = await expectCreated(result, path.join(root, name, "f.000"));
    expect(await pathExists(created)).toBe(true);
    expect(await pathExists(cwdCandidate)).toBe(false);
    expectRequested(result, "fs_mktemp", [`${name}/*`]);
    expect(result.requests.some((request: { action: string }) : boolean => request.action === "external_directory")).toBe(false);
  }],
  ["mktemp hardening", "uses the default template when it is omitted", async ({ root, sb }) => {
    const created: string = await expectCreated(await runMktemp(sb, { tmpdir: root }), path.join(root, "tmp.0000000000"));
    expect(await pathExists(created)).toBe(true);
  }],
  ["mktemp hardening", "uses the trusted OS tmpdir when tmpdir is omitted", async ({ sb }) => {
    const template: string = `${unique("opencode-fs")}.XXXXXX`;
    const result: RunSpecResult<unknown> = await runMktemp(sb, { template });
    const created: string = output(result);
    runtimeRoots().push(created);
    expect(path.dirname(created)).toBe(path.resolve(os.tmpdir()));
    expect(await pathExists(created)).toBe(true);
    expectRequested(result, "fs_mktemp", [path.join(path.resolve(os.tmpdir()), "*")]);
  }],
  ["mktemp hardening", "creates private temporary directories with explicit modes", async ({ root, sb }) => {
    const created: string = output(await runMktemp(sb, { tmpdir: root, template: "d.XXX", directory: true }));
    expect(await modeOf(path.dirname(created), path.basename(created))).toBe(0o700);
  }],
  ["mktemp hardening", "rejects escaping template and suffix components without writing", async ({ root, outside, sb }) => {
    for (const suffix of ["/escape", "..\\escape", ".", "..", "a\0b"]) {
      await expectInvalid(sb, { tmpdir: root, template: "ok.XXX", suffix });
    }
    const escapeName: string = unique("escape");
    await expectInvalid(sb, { tmpdir: root, template: `../${escapeName}.XXX` });
    await expectInvalid(sb, { tmpdir: root, template: path.join(outside, "abs.XXX") });
    expect(await fs.readdir(outside)).toEqual([]);
    expect(await pathExists(path.join(path.dirname(root), `${escapeName}.000`))).toBe(false);
  }],
  ["mktemp hardening", "does not rename a file over an existing suffix target", async ({ root, sb }) => {
    await seed(root, { "x.000.suf": "keep" });
    await expect(runMktemp(sb, { tmpdir: root, template: "x.XXX", suffix: ".suf" })).rejects.toMatchObject({ code: "exists" });
    expect(await read(root, "x.000.suf")).toBe("keep");
    expect(await pathExists(path.join(root, "x.000"))).toBe(false);
  }],
  ["mktemp hardening", "does not rename a directory over an existing suffix target", async ({ root, sb }) => {
    const target: string = path.join(root, "d.000.suf");
    await fs.mkdir(target);
    await fs.writeFile(path.join(target, "keep"), "keep");
    await expect(runMktemp(sb, { tmpdir: root, template: "d.XXX", suffix: ".suf", directory: true })).rejects.toMatchObject({ code: "exists" });
    expect(await read(root, "d.000.suf/keep")).toBe("keep");
  }],
  ["mktemp hardening", "gates an outside tmpdir and creates nothing when denied", async ({ outside, sb }) => {
    await expect(runMktemp(sb, { tmpdir: outside, template: "t.XXX" }, { deny: true })).rejects.toThrow("permission denied by test");
    expect(await fs.readdir(outside)).toEqual([]);
    const allowed: RunSpecResult<unknown> = await runMktemp(sb, { tmpdir: outside, template: "t.XXX" });
    await expectCreated(allowed, path.join(outside, "t.000"));
    expectRequested(allowed, "external_directory", [`${outside}/*`]);
  }],
  ["mktemp hardening", "gates a tmpdir symlink by its outside target", async ({ root, outside, sb }) => {
    const linkTarget: string = path.join(root, "tmplink");
    await fs.symlink(outside, linkTarget, "dir");
    await expect(runMktemp(sb, { tmpdir: "tmplink", template: "t.XXX" }, { deny: true })).rejects.toThrow("permission denied by test");
    expect(await fs.readdir(outside)).toEqual([]);
    const allowed: RunSpecResult<unknown> = await runMktemp(sb, { tmpdir: "tmplink", template: "t.XXX" });
    expect(output(allowed)).toBe(`${outside}/t.000`);
    expectRequested(allowed, "external_directory", [`${outside}/*`]);
  }],
  ["mktemp hardening", "maps a creation failure to a stable error code", async ({ root, sb }) => {
    const longTemplate: string = `${"a".repeat(260)}.XXX`;
    await expect(runMktemp(sb, { tmpdir: root, template: longTemplate })).rejects.toMatchObject({ code: "io" });
  }],
]);

/**
 * Builds a branching synthetic tree and returns its entry count.
 *
 * @param root -
 * @returns
 */
async function makeSyntheticTree(root: string): Promise<number> {
  const branches: number = 8;
  const subdirectories: number = 8;
  const entries: number = 80;
  const source: string = path.join(root, "tree");
  await fs.mkdir(source);
  for (let branch: number = 0; branch < branches; branch++) {
    const branchDir: string = path.join(source, `d${branch}`);
    await fs.mkdir(branchDir);
    for (let sub: number = 0; sub < subdirectories; sub++) {
      const subDir: string = path.join(branchDir, `s${sub}`);
      await fs.mkdir(subDir);
      await Promise.all(
        Array.from({ length: entries }, (_: unknown, index: number) : Promise<void> =>
          fs.writeFile(path.join(subDir, `f${index}`), "x"),
        ),
      );
    }
  }
  return 1 + branches + branches * subdirectories + branches * subdirectories * entries;
}

/**
 * Runs mktemp with the mutation fixture.
 *
 * @param sb -
 * @param input -
 * @param options -
 * @returns
 */
async function runMktemp(sb: Sandbox, input: unknown, options: RunSpecOptions = {}): Promise<RunSpecResult<unknown>> {
  return runSpec(mktempTool, input, sb, options);
}

/**
 * Returns the trimmed stdout of a mktemp run.
 *
 * @param result -
 * @returns
 */
function output(result: RunSpecResult<unknown>): string {
  return result.result.stdout.toString().trim();
}

/**
 * Asserts a created path and that it exists.
 *
 * @param result -
 * @param expected -
 * @returns
 */
async function expectCreated(result: RunSpecResult<unknown>, expected: string): Promise<string> {
  const created: string = output(result);
  expect(created).toBe(expected);
  expect(await pathExists(created)).toBe(true);
  return created;
}
