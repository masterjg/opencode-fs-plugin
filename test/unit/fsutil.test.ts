/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import * as net from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { FsError } from "../../src/core/errors.js";
import {
  copyTree,
  ensureParent,
  formatDate,
  isExists,
  isSubpath,
  lookupGroup,
  lookupUser,
  resolveGid,
  resolveUid,
  modeString,
  num,
  preserve,
  typeName,
  walk,
  walkAll,
} from "../../src/core/fsutil.js";
import { makeRoot } from "../helpers.js";

const roots: string[] = [];
const execFileAsync: { (file: string): PromiseWithChild<{ stdout: string; stderr: string; }>; (file: string, args: readonly string[] | undefined | null): PromiseWithChild<{ stdout: string; stderr: string; }>; (file: string, options: ExecFileOptionsWithBufferEncoding): PromiseWithChild<{ stdout: NonSharedBuffer; stderr: NonSharedBuffer; }>; (file: string, args: readonly string[] | undefined | null, options: ExecFileOptionsWithBufferEncoding): PromiseWithChild<{ stdout: NonSharedBuffer; stderr: NonSharedBuffer; }>; (file: string, options: ExecFileOptionsWithStringEncoding): PromiseWithChild<{ stdout: string; stderr: string; }>; (file: string, args: readonly string[] | undefined | null, options: ExecFileOptionsWithStringEncoding): PromiseWithChild<{ stdout: string; stderr: string; }>; (file: string, options: ExecFileOptions | undefined | null): PromiseWithChild<{ stdout: string | NonSharedBuffer; stderr: string | NonSharedBuffer; }>; (file: string, args: readonly string[] | undefined | null, options: ExecFileOptions | undefined | null): PromiseWithChild<{ stdout: string | NonSharedBuffer; stderr: string | NonSharedBuffer; }>; } = promisify(execFile);

afterEach(async () : Promise<void> => {
  for (const root of (((roots.splice(0) as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<string> {
  const root: string = await makeRoot();
  roots.push(root);
  return root;
}

describe("fsutil walk and copy", () : void => {
  it("walks recursively with hidden and depth controls", async () : Promise<void> => {
    const root: string = await setup();
    await fs.mkdir(path.join(root, "dir/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "dir/a"), "a");
    await fs.writeFile(path.join(root, "dir/.hidden"), "h");
    await fs.writeFile(path.join(root, "dir/sub/deep"), "d");
    const names: string[] = [];
    for await (const entry of (((walk(path.join(root, "dir"), { recursive: true, includeHidden: true }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) names.push(entry.name);
    expect(names).toEqual(expect.arrayContaining([
                                                   "a",
                                                   ".hidden",
                                                   "sub",
                                                 ]));
    const shallow: string[] = [];
    for await (const entry of (((walk(path.join(root, "dir"), { recursive: true, maxDepth: 1 }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) shallow.push(entry.name);
    expect(shallow).toContain("sub");
    expect(shallow).not.toContain("deep");
    const hidden: string[] = [];
    for await (const entry of (((walk(path.join(root, "dir"), { recursive: true }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) hidden.push(entry.name);
    expect(hidden).not.toContain(".hidden");
    const flat: string[] = [];
    for await (const entry of (((walk(path.join(root, "dir"), { recursive: false, includeHidden: true }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) flat.push(entry.name);
    expect(flat).toContain("a");
    expect(flat).not.toContain("deep");
    await expect(collectWalk(path.join(root, "missing"))).rejects.toBeInstanceOf(FsError);
  });

  it("walks symlinks when requested and stops on abort", async () : Promise<void> => {
    const root: string = await setup();
    await fs.mkdir(path.join(root, "dir"));
    await fs.mkdir(path.join(root, "target"));
    await fs.writeFile(path.join(root, "target/a"), "a");
    await fs.symlink(path.join(root, "target"), path.join(root, "dir/link"));
    const names: string[] = [];
    for await (const entry of (((walk(path.join(root, "dir"), { recursive: true, followSymlinks: true }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) names.push(entry.name);
    expect(names).toContain("a");
    const controller: AbortController = new AbortController();
    controller.abort();
    await expect(collectWalk(path.join(root, "dir"), controller.signal)).rejects.toMatchObject({ code: "interrupted" });
  });

  it("collects trees concurrently in depth-first order", async () : Promise<void> => {
    const root: string = await setup();
    await fs.mkdir(path.join(root, "dir/sub/deep"), { recursive: true });
    await fs.writeFile(path.join(root, "dir/a"), "a");
    await fs.writeFile(path.join(root, "dir/.hidden"), "h");
    await fs.writeFile(path.join(root, "dir/sub/deep/file"), "d");

    const sequential: string[] = [];
    for await (const entry of (((walk(path.join(root, "dir"), { recursive: true, includeHidden: true }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) {
      sequential.push(entry.path);
    }
    const concurrent: WalkEntry[] = await walkAll(path.join(root, "dir"), {
      recursive: true,
      includeHidden: true,
      concurrency: 4,
    });
    expect(concurrent.map((entry: WalkEntry) : string => entry.path)).toEqual(sequential);

    const shallow: WalkEntry[] = await walkAll(path.join(root, "dir"), { recursive: true, maxDepth: 1, concurrency: 2 });
    expect(shallow.map((entry: WalkEntry) : string => entry.name)).not.toContain("deep");
    const flat: WalkEntry[] = await walkAll(path.join(root, "dir"), { recursive: false, concurrency: 2 });
    expect(flat.map((entry: WalkEntry) : string => entry.name)).toContain("a");
    expect(flat.map((entry: WalkEntry) : string => entry.name)).toContain("sub");
    expect(flat.map((entry: WalkEntry) : string => entry.name)).not.toContain("deep");
  });

  it("skips unreadable symlink targets while walking concurrently", async () : Promise<void> => {
    const root: string = await setup();
    await fs.mkdir(path.join(root, "dir"));
    await fs.symlink("missing", path.join(root, "dir/dangling"));
    const followed: WalkEntry[] = await walkAll(path.join(root, "dir"), {
      recursive: true,
      followSymlinks: true,
      concurrency: 2,
    });
    expect(followed.map((entry: WalkEntry) : string => entry.name)).not.toContain("dangling");
    const plain: WalkEntry[] = await walkAll(path.join(root, "dir"), { recursive: true, concurrency: 2 });
    expect(plain.map((entry: WalkEntry) : string => entry.name)).toContain("dangling");

    const controller: AbortController = new AbortController();
    controller.abort();
    await expect(
      walkAll(path.join(root, "dir"), { recursive: true, signal: controller.signal }),
    ).rejects.toMatchObject({ code: "interrupted" });
    await expect(walkAll(path.join(root, "missing"))).rejects.toBeInstanceOf(FsError);
  });

  it("copies files, directories, symlinks and skips newer targets", async () : Promise<void> => {
    const root: string = await setup();
    const src: string = path.join(root, "src");
    const dest: string = path.join(root, "dest");
    await fs.mkdir(path.join(src, "sub"), { recursive: true });
    await fs.writeFile(path.join(src, "sub/a"), "a");
    await fs.symlink("sub/a", path.join(src, "link"));
    const copied: number = await copyTree(
                                   src,
                                   dest,
                                   { recursive: true, concurrency: 2, dereference: false, preserve: true },
                                 );
    expect(copied).toBeGreaterThan(0);
    expect((await fs.lstat(path.join(dest, "link"))).isSymbolicLink()).toBe(true);
    await fs.writeFile(path.join(root, "newer"), "new");
    await fs.utimes(
            path.join(root, "newer"),
            new Date(),
            new Date(Date.now() + 10_000),
          );
    expect(await copyTree(
                   path.join(src, "sub/a"),
                   path.join(root, "newer"),
                   { concurrency: 1, update: true }),
                 ).toBe(0);
    expect(await copyTree(
                   path.join(src, "sub/a"),
                   path.join(root, "existing"),
                   { concurrency: 1 }),
                 ).toBe(1);
    expect(await copyTree(
                   path.join(src, "sub/a"),
                   path.join(root, "existing"),
                   { concurrency: 1, noClobber: true }),
                 ).toBe(0);
    await expect(copyTree(
                   src,
                   path.join(root, "x"),
                   { concurrency: 1 }),
                 ).rejects.toMatchObject({ code: "not-file" });
    const controller: AbortController = new AbortController();
    controller.abort();
    await expect(copyTree(
                   path.join(src, "sub/a"),
                   path.join(root, "aborted"),
                   { concurrency: 1, signal: controller.signal }),
                 ).rejects.toMatchObject({ code: "interrupted" });
    await fs.writeFile(path.join(root, "symlink-source"), "x");
    await fs.unlink(path.join(root, "existing"));
    await fs.symlink(path.join(root, "symlink-source"), path.join(root, "existing"));
    expect(await copyTree(
                   path.join(src, "link"),
                   path.join(root, "existing"),
                   { concurrency: 1, dereference: false }),
                 ).toBe(1);
    expect((await fs.lstat(path.join(root, "existing"))).isSymbolicLink()).toBe(true);
  });

  it("rejects special files and reports parent errors", async () : Promise<void> => {
    const root: string = await setup();
    const fifo: string = path.join(root, "fifo");
    await execFileAsync("mkfifo", [fifo]);
    await expect(copyTree(
                   fifo,
                   path.join(root, "copy"),
                   { concurrency: 1 }),
                 ).rejects.toMatchObject({
      code: "unsupported",
    });
    await fs.writeFile(path.join(root, "file"), "x");
    await expect(ensureParent(path.join(root, "file/child"))).rejects.toBeInstanceOf(FsError);
    await expect(preserve(path.join(root, "missing"), await fs.lstat(path.join(root, "file")))).rejects.toBeInstanceOf(FsError);
  });
});

describe("fsutil id resolution", () : void => {
  it("resolves numeric and named ids", async () : Promise<void> => {
    expect(await resolveUid("1000")).toBe(1000);
    expect(await resolveGid("1000")).toBe(1000);
    expect(await resolveUid(os.userInfo().username)).toBe(os.userInfo().uid);
    expect(await resolveGid(String(os.userInfo().gid))).toBe(os.userInfo().gid);
    expect(await resolveGid(await lookupGroup(os.userInfo().gid))).toBe(os.userInfo().gid);
    await expect(resolveUid("definitely-not-a-user")).rejects.toMatchObject({ code: "invalid" });
    await expect(resolveGid("definitely-not-a-group")).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("fsutil metadata helpers", () : void => {
  it("looks up users, groups and names", async () : Promise<void> => {
    expect(await lookupUser(process.getuid?.() ?? 0)).toBeTruthy();
    expect(await lookupUser(999999)).toBe("999999");
    expect(await lookupGroup(process.getgid?.() ?? 0)).toBeTruthy();
    expect(await lookupGroup(999999)).toBe("999999");
  });

  it("formats dates, types and modes", async () : Promise<void> => {
    const root: string = await setup();
    const file: string = path.join(root, "a");
    await fs.writeFile(file, "x");
    expect(formatDate(new Date())).toMatch(/\w{3} \d{2} \d{2}:\d{2}/);
    expect(formatDate(new Date("2000-01-01T00:00:00Z"))).toContain("2000");
    expect(typeName(await fs.lstat(file))).toBe("regular file");
    expect(typeName(await fs.lstat(root))).toBe("directory");
    await fs.symlink(file, path.join(root, "link"));
    expect(typeName(await fs.lstat(path.join(root, "link")))).toBe("symbolic link");
    expect(modeString(await fs.lstat(file))).toMatch(/^-/);
    expect(num(5)).toBe(5);
    expect(num(5n)).toBe(5);
  });

  it("detects sockets, fifos and subpaths", async () : Promise<void> => {
    const root: string = await setup();
    const fifo: string = path.join(root, "fifo-type");
    await execFileAsync("mkfifo", [fifo]);
    expect(typeName(await fs.lstat(fifo))).toBe("fifo");
    const socketPath: string = path.join(root, "sock");
    const server: net.Server = net.createServer();
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : net.Server => server.listen(socketPath, resolve));
    expect(typeName(await fs.lstat(socketPath))).toBe("socket");
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : net.Server => server.close(() : void => resolve()));
    expect(isSubpath(root, path.join(root, "a"))).toBe(true);
    expect(isSubpath(root, path.join(root, "../a"))).toBe(false);
    expect(isExists(Object.assign(new Error("x"), { code: "EEXIST" }))).toBe(true);
    expect(isExists(new Error("x"))).toBe(false);
  });
});

async function collectWalk(root: string, signal?: AbortSignal): Promise<string[]> {
  const names: string[] = [];
  for await (const entry of (((walk(root, { recursive: true, ...(signal === undefined ? {} : { signal }) }) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>) as unknown as AsyncIterable<WalkEntry>)) names.push(entry.name);
  return names;
}
