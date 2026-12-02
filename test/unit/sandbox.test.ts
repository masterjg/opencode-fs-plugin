import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Dirent } from "node:fs";
import { FsError } from "../../src/core/errors.js";
import { Sandbox } from "../../src/core/sandbox.js";
import type { ResolvedTarget } from "../../src/core/sandbox.js";
import { makeOutside, makeRoot } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Creates a sandbox rooted at a fresh temporary directory.
 *
 * @returns {Promise<{ root: string; sb: Sandbox }>}
 */
async function sandbox(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

describe("Sandbox", () : void => {
  it("rejects empty roots", async () : Promise<void> => {
    await expect(Sandbox.create("")).rejects.toMatchObject({ code: "empty" });
  });

  it("falls back to the lexical root when it does not exist", async () : Promise<void> => {
    const root: string = path.join(await makeRoot(), "missing");
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    expect(sb.root).toBe(root);
  });

  it("resolves create targets and reports containment", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const target: ResolvedTarget = await sb.resolveForCreate("build/nested");
    expect(target.full).toBe(path.join(root, "build/nested"));
    expect(target.outside).toBe(false);
    expect(sb.resource(target.full)).toBe("build/nested");
    expect(sb.resource(sb.root)).toBe(".");
  });

  it("detects lexical and symlink escapes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    await fs.symlink(
      outside.dir,
      path.join(root, "somedir"),
      "dir",
    );

    const lexical: ResolvedTarget = await sb.resolveForCreate(path.join(
      "..",
      path.basename(outside.dir),
      "new",
    ),
    );
    expect(lexical.outside).toBe(true);

    const viaLink: ResolvedTarget = await sb.resolveForCreate("somedir/new");
    expect(viaLink.outside).toBe(true);
    expect(viaLink.full).toBe(path.join(outside.dir, "new"));
  });

  it("resolves existing targets without following the final link", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const outside: { dir: string; file: string; } = await makeOutside();
    roots.push(outside.dir);
    const link: string = path.join(root, "filelink");
    await fs.symlink(outside.file, link);

    const target: ResolvedTarget = await sb.resolveExisting("filelink");
    expect(target.full).toBe(link);
    expect(target.outside).toBe(false);

    const followed: ResolvedTarget = await sb.resolveFollow("filelink");
    expect(followed.full).toBe(outside.file);
    expect(followed.outside).toBe(true);
  });

  it("refuses the root and missing targets", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await sandbox();
    await expect(sb.resolveExisting(".")).rejects.toMatchObject({ code: "outside" });
    await expect(sb.resolveExisting("missing")).rejects.toMatchObject({ code: "not-found" });
  });

  it("resolves parents for replacement targets", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const parent: ResolvedTarget = await sb.resolveParent("a/b/c");
    expect(parent.full).toBe(path.join(root, "a/b"));
    expect(parent.outside).toBe(false);
  });

  it("supports metadata helpers", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const file: string = path.join(root, "a.txt");
    await fs.writeFile(file, "hello");
    expect((await sb.lstat(file)).isFile()).toBe(true);
    expect((await sb.stat(file)).size).toBe(5);
    expect((await sb.readdir(root)).map((entry: Dirent<string>) : string => entry.name)).toContain("a.txt");
    expect(await sb.exists(file)).toBe(true);
    expect(await sb.exists(path.join(root, "no"))).toBe(false);
    expect(sb.boundaryFor(file, "file")).toBe(root);
    expect(sb.boundaryFor(root, "directory")).toBe(root);
  });

  it("maps missing and permission errors", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await sandbox();
    await expect(sb.lstat(path.join(sb.root, "nope"))).rejects.toMatchObject({ code: "not-found" });
    await expect(sb.stat(path.join(sb.root, "nope"))).rejects.toMatchObject({ code: "not-found" });
    await expect(sb.resolveFollow(path.join(sb.root, "nope"))).rejects.toMatchObject({
      code: "not-found",
    });
  });

  it("blocks destructive operations on hard stops", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await sandbox();
    expect(() : void => sb.assertSafeToDelete(sb.root)).toThrow(FsError);
    expect(() : void => sb.assertSafeToDelete(path.dirname(sb.root))).toThrow(FsError);
    expect(() : void => sb.assertSafeToDelete("/")).toThrow(FsError);
    expect(() : void => sb.assertSafeToDelete("/etc")).toThrow(FsError);
    expect(() : void => sb.assertSafeToDelete(path.join(sb.root, "ok"))).not.toThrow();
  });

  it("rejects empty and NUL paths", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await sandbox();
    await expect(sb.resolveForCreate("")).rejects.toMatchObject({ code: "empty" });
    await expect(sb.resolveForCreate("a\0b")).rejects.toMatchObject({ code: "invalid" });
    await expect(sb.resolveExisting("")).rejects.toMatchObject({ code: "empty" });
  });

  it("creates nested targets whose ancestors do not exist", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const target: ResolvedTarget = await sb.resolveForCreate("a/b/c/d");
    expect(target.full).toBe(path.join(root, "a/b/c/d"));
    expect(target.outside).toBe(false);
  });

  it("reports existing files through links and rejects broken links", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const link: string = path.join(root, "broken");
    await fs.symlink(path.join(root, "missing"), link);
    await expect(sb.resolveFollow("broken")).rejects.toMatchObject({ code: "not-found" });
    expect(await sb.exists(link)).toBe(true);
  });

  it("maps non-missing resolution failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const file: string = path.join(root, "plain.txt");
    await fs.writeFile(file, "x");
    const loop: string = path.join(root, "loop");
    await fs.symlink("loop", loop);
    await expect(sb.resolveFollow("loop/inner")).rejects.toMatchObject({ code: "access" });
    await expect(sb.resolveExisting("loop/inner")).rejects.toMatchObject({ code: "access" });
    await expect(sb.resolveForWrite("loop/inner")).rejects.toMatchObject({ code: "access" });
    await expect(sb.stat(path.join(root, "loop/inner"))).rejects.toMatchObject({ code: "access" });
    await expect(sb.exists(path.join(root, "loop/inner"))).rejects.toMatchObject({ code: "access" });
    await expect(sb.readdir(file)).rejects.toMatchObject({ code: "not-found" });
  });

  it("maps a dangling and a looping ancestor", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await sandbox();
    const dangling: string = path.join(root, "dangling");
    await fs.symlink(path.join(root, "missing"), dangling);
    await expect(sb.resolveParent("dangling/x")).rejects.toMatchObject({ code: "not-found" });
    const loop: string = path.join(root, "loop");
    await fs.symlink("loop", loop);
    await expect(sb.resolveForCreate("loop/sub/x")).rejects.toMatchObject({ code: "access" });
    const absent: string = path.join("/", `fs-plugin-absent-${process.pid}`);
    const absentSandbox: Sandbox = await Sandbox.create(absent);
    const target: ResolvedTarget = await absentSandbox.resolveForCreate("a");
    expect(target.full).toBe(path.join(absent, "a"));
    expect(target.outside).toBe(true);
  });
});
