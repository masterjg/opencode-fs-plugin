import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Dirent } from "node:fs";
import { FsError } from "../../src/core/errors.js";
import { Sandbox } from "../../src/core/sandbox.js";
import type { ResolvedTarget } from "../../src/core/sandbox.js";
import { makeSandbox, makeOutside, makeRoot } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

/**
 * Requires a pending sandbox operation to reject with a stable error code.
 *
 * @param operation - Pending operation.
 * @param code - Expected error code.
 * @returns Resolves once the rejection matches.
 */
async function requireCode(operation: Promise<unknown>, code: string): Promise<void> {
  const [settled] = await Promise.allSettled([operation]);
  expect(settled).toMatchObject({ status: "rejected", reason: { code } });
}

/** One named sandbox body, registered as a test in insertion order. */
type SandboxCase = () => Promise<void>;

const CASES: Readonly<Record<string, SandboxCase>> = {
  "rejects empty roots": async () : Promise<void> => {
    const empty: Promise<Sandbox> = Sandbox.create("");
    await requireCode(empty, "empty");
  },
  async "falls back to the lexical root when it does not exist"() : Promise<void> {
    const missing: string = path.join(await makeRoot(), "missing");
    runtimeRoots().push(missing);
    const lexical: Sandbox = await Sandbox.create(missing);
    expect(lexical.root).toBe(missing);
  },
  "resolves create targets and reports containment": async function resolvesCreateTargets() : Promise<void> {
    const pair: { root: string; sb: Sandbox } = await makeSandbox();
    const target: ResolvedTarget = await pair.sb.resolveForCreate("build/nested");
    expect(target.full).toBe(path.join(pair.root, "build/nested"));
    expect(target.outside).toBe(false);
    expect(pair.sb.resource(target.full)).toBe("build/nested");
    expect(pair.sb.resource(pair.sb.root)).toBe(".");
  },
  async "detects lexical and symlink escapes"() : Promise<void> {
    const pair = await makeSandbox();
    const outside: { dir: string; file: string } = await makeOutside();
    runtimeRoots().push(outside.dir);
    await fs.symlink(outside.dir, path.join(pair.root, "somedir"), "dir");
    const lexical: ResolvedTarget = await pair.sb.resolveForCreate(path.join(
      "..",
      path.basename(outside.dir),
      "new",
    ));
    expect(lexical.outside).toBe(true);
    const viaLink: ResolvedTarget = await pair.sb.resolveForCreate("somedir/new");
    expect(viaLink.outside).toBe(true);
    expect(viaLink.full).toBe(path.join(outside.dir, "new"));
  },
  "resolves existing targets without following the final link": async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox();
    const link: string = path.join(root, "filelink");
    const outside: { dir: string; file: string } = await makeOutside();
    runtimeRoots().push(outside.dir);
    await fs.symlink(outside.file, link);
    const target: ResolvedTarget = await sb.resolveExisting("filelink");
    expect(target.full).toBe(link);
    expect(target.outside).toBe(false);
    const followed: ResolvedTarget = await sb.resolveFollow("filelink");
    expect(followed.full).toBe(outside.file);
    expect(followed.outside).toBe(true);
  },
  async "refuses the root and missing targets"() : Promise<void> {
    const { sb }: { sb: Sandbox } = await makeSandbox();
    const refusals: readonly (readonly [() => Promise<ResolvedTarget>, string])[] = [
      [() : Promise<ResolvedTarget> => sb.resolveExisting("."), "outside"],
      [() : Promise<ResolvedTarget> => sb.resolveExisting("missing"), "not-found"],
    ];
    for (const refusal of refusals) await requireCode(refusal[0](), refusal[1]);
  },
  "resolves parents for replacement targets": async () : Promise<void> => {
    const pair = await makeSandbox();
    const parent: ResolvedTarget = await pair.sb.resolveParent("a/b/c");
    expect(parent.full).toBe(path.join(pair.root, "a/b"));
    expect(parent.outside).toBe(false);
  },
  async "supports metadata helpers"() : Promise<void> {
    const pair: { root: string; sb: Sandbox } = await makeSandbox();
    const file: string = path.join(pair.root, "a.txt");
    await fs.writeFile(file, "hello");
    expect((await pair.sb.lstat(file)).isFile()).toBe(true);
    expect((await pair.sb.stat(file)).size).toBe(5);
    expect((await pair.sb.readdir(pair.root)).map((entry: Dirent<string>) : string => entry.name)).toContain("a.txt");
    expect(await pair.sb.exists(file)).toBe(true);
    expect(await pair.sb.exists(path.join(pair.root, "no"))).toBe(false);
    expect(pair.sb.boundaryFor(file, "file")).toBe(pair.root);
    expect(pair.sb.boundaryFor(pair.root, "directory")).toBe(pair.root);
  },
  "maps missing and permission errors": async () : Promise<void> => {
    const { sb }: { sb: Sandbox } = await makeSandbox();
    const name: string = path.join(sb.root, "nope");
    const probes: readonly { probe: () => Promise<unknown>; code: string }[] = [
      { probe: () : Promise<unknown> => sb.lstat(name), code: "not-found" },
      { probe: () : Promise<unknown> => sb.stat(name), code: "not-found" },
      { probe: () : Promise<unknown> => sb.resolveFollow(name), code: "not-found" },
    ];
    for (const row of probes) await requireCode(row.probe(), row.code);
  },
  async "blocks destructive operations on hard stops"() : Promise<void> {
    const { sb } = await makeSandbox();
    const stops: readonly string[] = [sb.root, path.dirname(sb.root), "/", "/etc"];
    for (const target of stops) expect(() : void => sb.assertSafeToDelete(target)).toThrow(FsError);
    expect(() : void => sb.assertSafeToDelete(path.join(sb.root, "ok"))).not.toThrow();
  },
  "rejects empty and NUL paths": async function rejectsEmptyAndNulPaths() : Promise<void> {
    const { sb } = await makeSandbox();
    const attempts: readonly { run: () => Promise<ResolvedTarget>; code: string }[] = [
      { run: () : Promise<ResolvedTarget> => sb.resolveForCreate(""), code: "empty" },
      { run: () : Promise<ResolvedTarget> => sb.resolveForCreate("a\0b"), code: "invalid" },
      { run: () : Promise<ResolvedTarget> => sb.resolveExisting(""), code: "empty" },
    ];
    for (const { run, code } of attempts) await requireCode(run(), code);
  },
  async "creates nested targets whose ancestors do not exist"() : Promise<void> {
    const root: string = await makeRoot();
    runtimeRoots().push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const nested: ResolvedTarget = await sb.resolveForCreate("a/b/c/d");
    const expected: string = path.join(root, "a/b/c/d");
    expect(nested.outside).toBe(false);
    expect(nested.full).toBe(expected);
  },
  "reports existing files through links and rejects broken links": async () : Promise<void> => {
    const fixture = await makeSandbox();
    const link: string = path.join(fixture.root, "broken");
    await fs.symlink(path.join(fixture.root, "missing"), link);
    await requireCode(fixture.sb.resolveFollow("broken"), "not-found");
    expect(await fixture.sb.exists(link)).toBe(true);
  },
  async "maps non-missing resolution failures"() : Promise<void> {
    const sb: Sandbox = (await makeSandbox()).sb;
    const root: string = sb.root;
    const loop: string = root + "/loop";
    await fs.symlink("loop", loop);
    const file: string = path.join(root, "plain.txt");
    await fs.writeFile(file, "x");
    const failures: readonly [() => Promise<unknown>, string][] = [
      [() : Promise<unknown> => sb.resolveFollow("loop/inner"), "access"],
      [() : Promise<unknown> => sb.resolveExisting("loop/inner"), "access"],
      [() : Promise<unknown> => sb.resolveForWrite("loop/inner"), "access"],
      [() : Promise<unknown> => sb.stat(path.join(root, "loop/inner")), "access"],
      [() : Promise<unknown> => sb.exists(path.join(root, "loop/inner")), "access"],
      [() : Promise<unknown> => sb.readdir(file), "not-found"],
    ];
    for (const [failure, code] of failures) await requireCode(failure(), code);
  },
  "maps a dangling and a looping ancestor": async () : Promise<void> => {
    const root: string = await makeRoot();
    runtimeRoots().push(root);
    const sb: Sandbox = await Sandbox.create(root);
    const dangling: string = path.join(root, "dangling");
    await fs.symlink(path.join(root, "missing"), dangling);
    await requireCode(sb.resolveParent("dangling/x"), "not-found");
    const loop: string = path.join(root, "loop");
    await fs.symlink("loop", loop);
    await requireCode(sb.resolveForCreate("loop/sub/x"), "access");
    const absent: string = path.join("/", `fs-plugin-absent-${process.pid}`);
    const absentSandbox: Sandbox = await Sandbox.create(absent);
    const target: ResolvedTarget = await absentSandbox.resolveForCreate("a");
    expect(target.full).toBe(path.join(absent, "a"));
    expect(target.outside).toBe(true);
  },
};

describe("Sandbox", () : void => {
  for (const name of Object.keys(CASES)) it(name, CASES[name]);
});
