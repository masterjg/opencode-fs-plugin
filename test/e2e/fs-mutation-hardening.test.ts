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
import { makeRoot, pathExists, runSpec } from "../helpers.js";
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

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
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
      if (property === "copyFile") {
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
      if (property === "rename") {
        return async (...args: Parameters<typeof fs.rename>) : Promise<void> => {
          if (mutationState().beforeRename !== null) {
            await mutationState().beforeRename(String(args[0]), String(args[1]));
          }
          if (mutationState().renameError) {
            throw Object.assign(new Error("EXDEV"), { code: "EXDEV" });
          }
          await target.rename(...args);
        };
      }
      return Reflect.get(target, property);
    },
  });
  await withRuntime(
    {
      ...base,
      fs: wrapped,
      randomBytes: (size: number): Buffer => Buffer.alloc(size),
      copyState,
    } as MutationRuntime,
    runTest,
  );
});

/**
 * Returns the current test's copy instrumentation.
 *
 * @returns
 */
function mutationState(): CopyState {
  return (getRuntime() as MutationRuntime).copyState;
}

/**
 * Creates a sandbox and a directory outside it.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; outside: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  const outside: string = await makeRoot("fs-plugin-outside-");
  runtimeRoots().push(root, outside);
  return {
    root,
    outside,
    sb: await Sandbox.create(root),
  };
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

describe("cp destination hardening", () : void => {
  it("follows an internal destination symlink without replacing the link", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src"), "new");
    await fs.writeFile(path.join(root, "target"), "old");
    await fs.symlink("target", path.join(root, "link"));
    await fs.mkdir(path.join(root, "real-dir"));
    await fs.symlink(
      "real-dir",
      path.join(root, "dir-link"),
      "dir",
    );

    await runSpec(
      cpTool,
      { sources: ["src"], destination: "link" },
      sb,
    );
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("new");
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
    expect(await fs.readlink(path.join(root, "link"))).toBe("target");

    await runSpec(
      cpTool,
      { sources: ["src"], destination: "dir-link" },
      sb,
    );
    expect(await fs.readFile(path.join(root, "real-dir/src"), "utf8")).toBe("new");
  });

  it("skips an existing destination with archive noClobber", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "target");
    await fs.writeFile(path.join(root, "existing"), "keep");
    await fs.symlink("target", path.join(root, "link"));

    const result: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources: ["link"],
        destination: "existing",
        archive: true,
        noClobber: true,
      },
      sb,
    );
    expect(result.result.metadata?.copied).toBe(0);
    expect(await fs.readFile(path.join(root, "existing"), "utf8")).toBe("keep");
    expect((await fs.lstat(path.join(root, "existing"))).isFile()).toBe(true);
  });

  it("fails closed on an existing symlink inside a recursive destination", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.chmod(outside, 0o750);
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(victim, "outside");
    await fs.chmod(victim, 0o640);
    await fs.mkdir(path.join(root, "dest/src"), { recursive: true });
    await fs.symlink(
      outside,
      path.join(root, "dest/src/sub"),
      "dir",
    );
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "src/sub/file"), "inside");

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["src"],
          destination: "dest",
          recursive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("outside");
    expect((await fs.stat(victim)).mode & 0o777).toBe(0o640);
    expect((await fs.stat(outside)).mode & 0o777).toBe(0o750);
    expect(await pathExists(path.join(outside, "file"))).toBe(false);
  });

  it("fails closed on an existing file symlink inside a recursive destination", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(victim, "outside");
    await fs.mkdir(path.join(root, "dest/src"), { recursive: true });
    await fs.symlink(victim, path.join(root, "dest/src/a"));
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src/a"), "inside");

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["src"],
          destination: "dest",
          recursive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("outside");
    expect(await fs.readFile(path.join(root, "src/a"), "utf8")).toBe("inside");
  });

  it("rejects a hard-link alias nested inside a recursive destination", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src/a"), "safe");
    await fs.mkdir(path.join(root, "dest/src"), { recursive: true });
    await fs.link(path.join(root, "src/a"), path.join(root, "dest/src/a"));

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["src"],
          destination: "dest",
          recursive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "src/a"), "utf8")).toBe("safe");
    expect(await fs.readFile(path.join(root, "dest/src/a"), "utf8")).toBe("safe");
  });

  it("replaces an internal destination symlink without touching its outside referent", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(path.join(root, "target"), "target");
    await fs.writeFile(victim, "victim");
    await fs.symlink("target", path.join(root, "link"));
    await fs.symlink(victim, path.join(root, "link2"));

    await runSpec(
      cpTool,
      {
        sources: ["link"],
        destination: "link2",
        archive: true,
      },
      sb,
    );
    expect(await fs.readlink(path.join(root, "link2"))).toBe("target");
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("target");
  });

  it("rejects an archived symlink copied onto itself", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "target");
    await fs.symlink("target", path.join(root, "link"));

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["link"],
          destination: "link",
          archive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readlink(path.join(root, "link"))).toBe("target");
  });

  it("still creates a missing destination under noClobber", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src"), "src");

    await runSpec(
      cpTool,
      {
        sources: ["src"],
        destination: "new",
        noClobber: true,
      },
      sb,
    );
    expect(await fs.readFile(path.join(root, "new"), "utf8")).toBe("src");
  });

  it("rejects copying an archived symlink onto its referent", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "keep");
    await fs.symlink("target", path.join(root, "link"));

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["link"],
          destination: "target",
          archive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("keep");
    expect((await fs.lstat(path.join(root, "target"))).isFile()).toBe(true);
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("copies a dangling archived symlink without a referent check", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.symlink("missing-target", path.join(root, "dangling"));

    await runSpec(
      cpTool,
      {
        sources: ["dangling"],
        destination: "copy",
        archive: true,
      },
      sb,
    );
    expect(await fs.readlink(path.join(root, "copy"))).toBe("missing-target");
    expect((await fs.lstat(path.join(root, "dangling"))).isSymbolicLink()).toBe(true);
  });

  it("does not create a noClobber destination's dangling symlink referent", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const target: string = path.join(outside, "created.txt");
    await fs.writeFile(path.join(root, "src"), "src");
    await fs.symlink(target, path.join(root, "dangling"));

    const result: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources: ["src"],
        destination: "dangling",
        noClobber: true,
      },
      sb,
    );
    expect(result.result.metadata?.copied).toBe(0);
    expect(await pathExists(target)).toBe(false);
    expect((await fs.lstat(path.join(root, "dangling"))).isSymbolicLink()).toBe(true);
  });

  it("denies an outside target reached through a destination symlink", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(path.join(root, "src"), "replacement");
    await fs.writeFile(victim, "original");
    await fs.symlink(victim, path.join(root, "link"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["src"], destination: "link" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await fs.readFile(victim, "utf8")).toBe("original");
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("gates and writes a dangling destination symlink target outside", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const target: string = path.join(outside, "created.txt");
    await fs.writeFile(path.join(root, "src"), "made");
    await fs.symlink(target, path.join(root, "dangling"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["src"], destination: "dangling" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await pathExists(target)).toBe(false);

    const allowed: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      { sources: ["src"], destination: "dangling" },
      sb,
    );
    expect(await fs.readFile(target, "utf8")).toBe("made");
    expect((await fs.lstat(path.join(root, "dangling"))).isSymbolicLink()).toBe(true);
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "external_directory", resources: [`${outside}/*`] }),
    );
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "fs_cp", resources: expect.arrayContaining([target]) }),
    );
  });

  it("rejects a destination symlink loop without writing", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src"), "src");
    await fs.symlink("loop", path.join(root, "loop"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["src"], destination: "loop" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "io" });
    expect(await fs.readFile(path.join(root, "src"), "utf8")).toBe("src");
  });

  it("rejects a hard-link alias of the source before writing", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "safe");
    await fs.link(path.join(root, "a"), path.join(root, "b"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["a"], destination: "b" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("safe");
    expect(await fs.readFile(path.join(root, "b"), "utf8")).toBe("safe");
  });

  it("overwrites a different inode on another device", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-test-");
    runtimeRoots().push(shm);
    const destination: string = path.join(shm, "dest");
    await fs.writeFile(path.join(root, "src"), "new");
    await fs.writeFile(destination, "old");

    await runSpec(
      cpTool,
      { sources: ["src"], destination },
      sb,
    );
    expect(await fs.readFile(destination, "utf8")).toBe("new");
  });

  it(
    "reports every copied file and directory at concurrency 8",
    async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const expected: number = await makeSyntheticTree(root);
    const copied: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources: ["tree"],
        destination: "copy",
        recursive: true,
      },
      sb,
      { concurrency: 8 },
    );
    expect(copied.result.metadata?.copied).toBe(expected);
    expect(await fs.readFile(path.join(root, "copy/d7/s7/f79"), "utf8")).toBe("x");
  },
    30_000,
  );

  it("bounds active copies across multiple deep sources", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const sources: string[] = [];
    const filesPerSource: number = 8;
    for (let source: number = 0; source < 8; source++) {
      const name: string = `src${source}`;
      sources.push(name);
      const deep: string = path.join(
        root,
        name,
        "one",
        "two",
      );
      await fs.mkdir(deep, { recursive: true });
      await Promise.all(
        Array.from({ length: filesPerSource }, (_: unknown, index: number) : Promise<void> =>
          fs.writeFile(path.join(deep, `f${index}`), "x"),
        ),
      );
    }
    await fs.mkdir(path.join(root, "dest"));

    mutationState().active = 0;
    mutationState().max = 0;
    mutationState().calls = 0;
    mutationState().yield = true;
    const result: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources,
        destination: "dest",
        recursive: true,
      },
      sb,
      { concurrency: 4 },
    );
    mutationState().yield = false;

    expect(mutationState().calls).toBe(sources.length * filesPerSource);
    expect(mutationState().max).toBeLessThanOrEqual(4);
    expect(mutationState().max).toBeGreaterThanOrEqual(2);
    expect(result.result.metadata?.copied).toBe(sources.length * 11);
  });
});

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

describe("mv destination hardening", () : void => {
  it("rejects moving a symlink onto its referent", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "keep");
    await fs.symlink("target", path.join(root, "link"));

    await expect(
      runSpec(
        mvTool,
        { sources: ["link"], destination: "target" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("keep");
    expect((await fs.lstat(path.join(root, "target"))).isFile()).toBe(true);
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("moves a dangling symlink without a referent check", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.symlink("missing-target", path.join(root, "dangling"));

    await runSpec(
      mvTool,
      { sources: ["dangling"], destination: "moved" },
      sb,
    );
    expect(await fs.readlink(path.join(root, "moved"))).toBe("missing-target");
    expect(await pathExists(path.join(root, "dangling"))).toBe(false);
  });

  it("still replaces an existing file with force", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await fs.writeFile(path.join(root, "b"), "b");

    await runSpec(
      mvTool,
      {
        sources: ["a"],
        destination: "b",
        force: true,
      },
      sb,
    );
    expect(await pathExists(path.join(root, "a"))).toBe(false);
    expect(await fs.readFile(path.join(root, "b"), "utf8")).toBe("a");
  });

  it("fails instead of deleting a nonempty destination directory", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "source"));
    await fs.writeFile(path.join(root, "source/inside"), "inside");
    await fs.mkdir(path.join(root, "dest/source"), { recursive: true });
    await fs.writeFile(path.join(root, "dest/source/keep"), "keep");

    await expect(
      runSpec(
        mvTool,
        {
          sources: ["source"],
          destination: "dest",
          force: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "not-empty" });
    expect(await fs.readFile(path.join(root, "source/inside"), "utf8")).toBe("inside");
    expect(await fs.readFile(path.join(root, "dest/source/keep"), "utf8")).toBe("keep");
  });

  it("refuses a cross-device move onto a destination symlink", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(path.join(root, "source"), "source");
    await fs.writeFile(victim, "victim");
    await fs.symlink(victim, path.join(root, "destlink"));
    mutationState().renameError = true;

    await expect(
      runSpec(
        mvTool,
        { sources: ["source"], destination: "destlink" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "source"), "utf8")).toBe("source");
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
  });

  it("keeps the source when a cross-device noClobber destination appears during the move", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const source: string = path.join(root, "source");
    const destination: string = path.join(root, "dest");
    await fs.writeFile(source, "source");
    mutationState().renameError = true;
    mutationState().beforeRename = async (_source: string, target: string): Promise<void> => {
      await fs.writeFile(target, "raced");
    };

    await expect(
      runSpec(
        mvTool,
        {
          sources: ["source"],
          destination,
          noClobber: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "cross-device" });
    expect(await fs.readFile(source, "utf8")).toBe("source");
    expect(await fs.readFile(destination, "utf8")).toBe("raced");
  });

  it("keeps a source when a cross-device update skips a nested entry", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "src/sub/a"), "source-a");
    await fs.writeFile(path.join(root, "src/sub/b"), "source-b");
    await fs.mkdir(path.join(root, "dest/src/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "dest/src/sub/a"), "dest-a");
    const future: Date = new Date(Date.now() + 120_000);
    await fs.utimes(
      path.join(root, "dest/src/sub/a"),
      future,
      future,
    );
    await fs.utimes(
      path.join(root, "src"),
      future,
      future,
    );
    await fs.utimes(
      path.join(root, "src/sub"),
      future,
      future,
    );
    mutationState().renameError = true;

    const move: Promise<RunSpecResult<{ verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; destination: string; }>> = runSpec(
      mvTool,
      {
        sources: ["src"],
        destination: "dest",
        update: true,
      },
      sb,
    );
    const error: unknown = await move.catch((value: unknown) : unknown => value);
    expect(error).toMatchObject({ code: "cross-device" });
    expect((error as Error).message).toContain("partial destination");
    expect(await fs.readFile(path.join(root, "src/sub/a"), "utf8")).toBe("source-a");
    expect(await fs.readFile(path.join(root, "src/sub/b"), "utf8")).toBe("source-b");
    expect(await fs.readFile(path.join(root, "dest/src/sub/a"), "utf8")).toBe("dest-a");
  });

  it("completes a mocked cross-device move onto a regular destination", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const source: string = path.join(root, "source");
    const destination: string = path.join(root, "dest");
    await fs.writeFile(source, "new");
    await fs.writeFile(destination, "old");
    mutationState().renameError = true;

    await runSpec(
      mvTool,
      { sources: ["source"], destination },
      sb,
    );
    expect(await pathExists(source)).toBe(false);
    expect(await fs.readFile(destination, "utf8")).toBe("new");
  });

  it("bounds EXDEV fallback copies with the shared limiter", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await Promise.all(
      Array.from({ length: 8 }, (_: unknown, index: number) : Promise<void> =>
        fs.writeFile(path.join(
          root,
          "src/sub",
          `f${index}`,
        ), "x"),
      ),
    );
    mutationState().renameError = true;
    mutationState().active = 0;
    mutationState().max = 0;
    mutationState().calls = 0;
    mutationState().yield = true;

    await runSpec(
      mvTool,
      { sources: ["src"], destination: "dest" },
      sb,
      { concurrency: 4 },
    );
    mutationState().yield = false;

    expect(await pathExists(path.join(root, "dest/sub/f7"))).toBe(true);
    expect(await pathExists(path.join(root, "src"))).toBe(false);
    expect(mutationState().calls).toBe(8);
    expect(mutationState().max).toBeLessThanOrEqual(4);
    expect(mutationState().max).toBeGreaterThanOrEqual(2);
  });

  it("refuses a destination under the source directory before any fallback", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src/file"), "keep");
    mutationState().renameError = true;

    await expect(
      runSpec(
        mvTool,
        { sources: ["src"], destination: "src/moved" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "src/file"), "utf8")).toBe("keep");
    expect(await pathExists(path.join(root, "src/moved"))).toBe(false);
  });
});

describe("preserve hardening", () : void => {
  it("refuses to preserve metadata through a symlink", async () : Promise<void> => {
    const { root, outside }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(victim, "victim");
    await fs.chmod(victim, 0o640);
    await fs.symlink(victim, path.join(root, "link"));

    await expect(
      preserve(path.join(root, "link"), await fs.stat(victim)),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
    expect((await fs.stat(victim)).mode & 0o777).toBe(0o640);
  });
});

describe("mktemp hardening", () : void => {
  it("resolves a relative tmpdir inside the sandbox", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const name: string = unique("mktemp-relative");
    const cwdCandidate: string = path.resolve(name);
    expect(await pathExists(cwdCandidate)).toBe(false);

    const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      { tmpdir: name, template: "f.XXX" },
      sb,
    );
    const created: string = result.result.stdout.toString().trim();
    expect(created).toBe(path.join(
      root,
      name,
      "f.000",
    ),
    );
    expect(await pathExists(created)).toBe(true);
    expect(await pathExists(cwdCandidate)).toBe(false);
    expect(result.requests).toContainEqual(
      expect.objectContaining({ action: "fs_mktemp", resources: [`${name}/*`] }),
    );
    expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);
  });

  it("uses the default template when it is omitted", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      { tmpdir: root },
      sb,
    );
    const created: string = result.result.stdout.toString().trim();
    expect(created).toBe(path.join(root, "tmp.0000000000"));
    expect(await pathExists(created)).toBe(true);
  });

  it("uses the trusted OS tmpdir when tmpdir is omitted", async () : Promise<void> => {
    const { sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const template: string = `${unique("opencode-fs")}.XXXXXX`;
    const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      { template },
      sb,
    );
    const created: string = result.result.stdout.toString().trim();
    runtimeRoots().push(created);
    expect(path.dirname(created)).toBe(path.resolve(os.tmpdir()));
    expect(await pathExists(created)).toBe(true);
    expect(result.requests).toContainEqual(
      expect.objectContaining({
        action: "fs_mktemp",
        resources: [path.join(path.resolve(os.tmpdir()), "*")],
      }),
    );
  });

  it("creates private temporary directories with explicit modes", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    {
      const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "d.XXX",
          directory: true,
        },
        sb,
      );
      const created: string = result.result.stdout.toString().trim();
      expect((await fs.stat(created)).mode & 0o777).toBe(0o700);
    }
  });

  it("rejects escaping template and suffix components without writing", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const escapeName: string = unique("escape");

    await expect(
      runSpec(
        mktempTool,
        { tmpdir: root, template: `../${escapeName}.XXX` },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        { tmpdir: root, template: path.join(outside, "abs.XXX") },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "/escape",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "..\\escape",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: ".",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "..",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "a\0b",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });

    expect(await fs.readdir(outside)).toEqual([]);
    expect(await pathExists(path.join(path.dirname(root), `${escapeName}.000`))).toBe(false);
  });

  it("does not rename a file over an existing suffix target", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "x.000.suf"), "keep");

    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "x.XXX",
          suffix: ".suf",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "exists" });
    expect(await fs.readFile(path.join(root, "x.000.suf"), "utf8")).toBe("keep");
    expect(await pathExists(path.join(root, "x.000"))).toBe(false);
  });

  it("does not rename a directory over an existing suffix target", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "d.000.suf"));
    await fs.writeFile(path.join(root, "d.000.suf/keep"), "keep");

    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "d.XXX",
          suffix: ".suf",
          directory: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "exists" });
    expect(await fs.readFile(path.join(root, "d.000.suf/keep"), "utf8")).toBe("keep");
  });

  it("gates an outside tmpdir and creates nothing when denied", async () : Promise<void> => {
    const { outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        mktempTool,
        { tmpdir: outside, template: "t.XXX" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await fs.readdir(outside)).toEqual([]);

    const allowed: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      { tmpdir: outside, template: "t.XXX" },
      sb,
    );
    const created: string = allowed.result.stdout.toString().trim();
    expect(created).toBe(path.join(outside, "t.000"));
    expect(await pathExists(created)).toBe(true);
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "external_directory", resources: [`${outside}/*`] }),
    );
  });

  it("gates a tmpdir symlink by its outside target", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.symlink(
      outside,
      path.join(root, "tmplink"),
      "dir",
    );

    await expect(
      runSpec(
        mktempTool,
        { tmpdir: "tmplink", template: "t.XXX" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await fs.readdir(outside)).toEqual([]);

    const allowed: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      { tmpdir: "tmplink", template: "t.XXX" },
      sb,
    );
    expect(allowed.result.stdout.toString().trim()).toBe(path.join(outside, "t.000"));
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "external_directory", resources: [`${outside}/*`] }),
    );
  });

  it("maps a creation failure to a stable error code", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        mktempTool,
        { tmpdir: root, template: `${"a".repeat(260)}.XXX` },
        sb,
      ),
    ).rejects.toMatchObject({ code: "io" });
  });
});
