import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import * as net from "node:net";
import { execFile, type PromiseWithChild } from "node:child_process";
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
  walkAll,
  type CopyOptions,
  type WalkEntry,
  type WalkOptions,
} from "../../src/core/fsutil.js";
import { makeRoot } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

const execFileAsync: (file: string, args: readonly string[]) => PromiseWithChild<{ stdout: string; stderr: string }> = promisify(execFile);

type Case = readonly [name: string, run: (root: string) => Promise<void>];

interface Group {
  readonly cases: readonly Case[];
  readonly name: string;
}

/**
 * Narrows case rows to the shared case shape.
 *
 * @param rows -
 * @returns
 */
function caseRows(rows: readonly Case[]): readonly Case[] {
  return rows;
}

/**
 * Creates a file tree below a root from relative path to contents.
 *
 * @param root -
 * @param entries -
 * @returns
 */
async function seed(root: string, entries: Readonly<Record<string, string>>): Promise<void> {
  for (const [relative, contents] of Object.entries(entries)) {
    const target: string = path.join(root, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents);
  }
}

/**
 * Creates a symbolic link below a root.
 *
 * @param root -
 * @param relative -
 * @param target -
 * @returns
 */
async function makeLink(root: string, relative: string, target: string): Promise<void> {
  await fs.symlink(target, path.join(root, relative));
}

/**
 * Returns the entry names of a walk.
 *
 * @param root -
 * @param options -
 * @returns
 */
async function names(root: string, options: WalkOptions = {}): Promise<string[]> {
  return (await walkAll(root, options)).map((entry: WalkEntry): string => entry.name);
}

/**
 * Walks hidden entries recursively at a chosen concurrency.
 *
 * @param root -
 * @param concurrency -
 * @returns
 */
function hiddenEntries(root: string, concurrency: number): Promise<WalkEntry[]> {
  return walkAll(root, { recursive: true, includeHidden: true, concurrency });
}

/**
 * Maps walk entries to their paths.
 *
 * @param entries -
 * @returns
 */
function entryPaths(entries: readonly WalkEntry[]): string[] {
  return entries.map((entry: WalkEntry): string => entry.path);
}

/**
 * Asserts the presence and absence sets of several walk options.
 *
 * @param root -
 * @param cases -
 * @returns
 */
async function expectWalks(root: string, cases: readonly (readonly [WalkOptions, readonly string[], readonly string[]])[]): Promise<void> {
  for (const [options, present, absent] of cases) {
    const walked: string[] = await names(root, options);
    for (const entry of present) expect(walked).toContain(entry);
    for (const entry of absent) expect(walked).not.toContain(entry);
  }
}

/**
 * Asserts that an operation rejects with a stable fs error code.
 *
 * @param operation -
 * @param code -
 * @returns
 */
async function expectCode(operation: Promise<unknown>, code: string): Promise<void> {
  const failure: unknown = await operation.catch((error: unknown): unknown => error);
  expect(failure).toMatchObject({ code });
}

/**
 * Asserts that an operation rejects with an aborted signal.
 *
 * @param start -
 * @returns
 */
async function expectInterrupted(start: (signal: AbortSignal) => Promise<unknown>): Promise<void> {
  await expectCode(start(AbortSignal.abort()), "interrupted");
}

/**
 * Asserts that every operation rejects with an `FsError`.
 *
 * @param operations -
 * @returns
 */
async function expectFsError(...operations: readonly Promise<unknown>[]): Promise<void> {
  for (const operation of operations) await expect(operation).rejects.toBeInstanceOf(FsError);
}

/**
 * Creates a tracked root and runs one case against it.
 *
 * @param run -
 * @returns
 */
async function runCase(run: (root: string) => Promise<void>): Promise<void> {
  const root: string = await makeRoot();
  runtimeRoots().push(root);
  await run(root);
}

const WALK_AND_COPY = [
  ["walks recursively with hidden and depth controls", async (root: string): Promise<void> => {
    await seed(root, { "dir/a": "a", "dir/.hidden": "h", "dir/sub/deep": "d" });
    const dir: string = path.join(root, "dir");
    expect(await names(dir, { recursive: true, includeHidden: true })).toEqual(expect.arrayContaining(["a", ".hidden", "sub"]));
    await expectWalks(dir, [
      [{ recursive: true, maxDepth: 1 }, ["sub"], ["deep"]],
      [{ recursive: true }, [], [".hidden"]],
      [{ recursive: false, includeHidden: true }, ["a"], ["deep"]],
    ]);
    await expectFsError(walkAll(path.join(root, "missing")));
  }],
  ["walks symlinks when requested and stops on abort", async (root: string): Promise<void> => {
    await fs.mkdir(path.join(root, "target"));
    await fs.writeFile(path.join(root, "target/a"), "a");
    await fs.mkdir(path.join(root, "dir"));
    await makeLink(root, "dir/link", path.join(root, "target"));
    const dir: string = path.join(root, "dir");
    expect(await names(dir, { recursive: true, followSymlinks: true })).toContain("a");
    await expectInterrupted((signal: AbortSignal): Promise<WalkEntry[]> => walkAll(dir, { recursive: true, signal }));
  }],
  ["collects trees concurrently in depth-first order", async (root: string): Promise<void> => {
    await seed(root, { "dir/a": "a", "dir/.hidden": "h", "dir/sub/deep/file": "d" });
    const dir: string = path.join(root, "dir");
    const sequential: string[] = entryPaths(await hiddenEntries(dir, 1));
    const concurrent: WalkEntry[] = await hiddenEntries(dir, 4);
    expect(entryPaths(concurrent)).toEqual(sequential);
    await expectWalks(dir, [
      [{ recursive: true, maxDepth: 1, concurrency: 2 }, [], ["deep"]],
      [{ recursive: false, concurrency: 2 }, ["a", "sub"], ["deep"]],
    ]);
  }],
  ["skips unreadable symlink targets while walking concurrently", async (root: string): Promise<void> => {
    await fs.mkdir(path.join(root, "dir"), { recursive: true });
    await makeLink(root, "dir/dangling", "missing");
    const dir: string = path.join(root, "dir");
    expect(await names(dir, { recursive: true, followSymlinks: true, concurrency: 2 })).not.toContain("dangling");
    expect(await names(dir, { recursive: true, concurrency: 2 })).toContain("dangling");
    await expectInterrupted((signal: AbortSignal): Promise<WalkEntry[]> => walkAll(dir, { recursive: true, signal }));
    await expectFsError(walkAll(path.join(root, "missing"), { recursive: true }));
  }],
  ["copies files, directories, symlinks and skips newer targets", async (root: string): Promise<void> => {
    await seed(root, { "src/sub/a": "a" });
    await makeLink(root, "src/link", "sub/a");
    const src: string = path.join(root, "src");
    const dest: string = path.join(root, "dest");
    const copied: number = await copyTree(src, dest, { recursive: true, concurrency: 2, dereference: false, preserve: true });
    expect(copied).toBeGreaterThan(0);
    expect((await fs.lstat(path.join(dest, "link"))).isSymbolicLink()).toBe(true);
    await fs.writeFile(path.join(root, "newer"), "new");
    await fs.utimes(path.join(root, "newer"), new Date(), new Date(Date.now() + 10_000));
    const copies: readonly [string, CopyOptions, number][] = [
      ["newer", { concurrency: 1, update: true }, 0],
      ["existing", { concurrency: 1 }, 1],
      ["existing", { concurrency: 1, noClobber: true }, 0],
    ];
    for (const [target, options, expected] of copies) expect(await copyTree(path.join(src, "sub/a"), path.join(root, target), options)).toBe(expected);
    await expectCode(copyTree(src, path.join(root, "x"), { concurrency: 1 }), "not-file");
    await expectInterrupted((signal: AbortSignal): Promise<number> => copyTree(path.join(src, "sub/a"), path.join(root, "aborted"), { concurrency: 1, signal }));
    await fs.writeFile(path.join(root, "symlink-source"), "x");
    await fs.unlink(path.join(root, "existing"));
    await makeLink(root, "existing", path.join(root, "symlink-source"));
    expect(await copyTree(path.join(src, "link"), path.join(root, "existing"), { concurrency: 1, dereference: false })).toBe(1);
    expect((await fs.lstat(path.join(root, "existing"))).isSymbolicLink()).toBe(true);
  }],
  ["rejects special files and reports parent errors", async (root: string): Promise<void> => {
    const fifo: string = path.join(root, "fifo");
    await execFileAsync("mkfifo", [fifo]);
    await expectCode(copyTree(fifo, path.join(root, "copy"), { concurrency: 1 }), "unsupported");
    await fs.writeFile(path.join(root, "file"), "x");
    await expectFsError(ensureParent(path.join(root, "file/child")));
    await expectFsError(preserve(path.join(root, "missing"), await fs.lstat(path.join(root, "file"))));
  }],
  ["maps copy failures for an existing target, a link loop and a long name", async (root: string): Promise<void> => {
    const source: string = path.join(root, "src");
    await fs.mkdir(source);
    await fs.writeFile(path.join(source, "a"), "a");
    const blocker: string = path.join(root, "blocker");
    await fs.writeFile(blocker, "x");
    await expectCode(copyTree(source, blocker, { concurrency: 1, recursive: true }), "exists");
    await makeLink(root, "loop", "loop");
    const failures: readonly [string, string, CopyOptions, string][] = [
      [path.join(source, "a"), path.join(root, "loop", "x"), { concurrency: 1 }, "access"],
      [path.join(source, "a"), path.join(root, "loop", "x"), { concurrency: 1, update: true }, "access"],
    ];
    for (const [from, to, options, code] of failures) await expectCode(copyTree(from, to, options), code);
    await makeLink(root, "src-link", path.join(source, "a"));
    await expectCode(copyTree(path.join(root, "src-link"), path.join(root, "x".repeat(300)), { concurrency: 1, dereference: false }), "io");
    const unreadable: string = path.join(root, "unreadable.txt");
    await fs.writeFile(unreadable, "x");
    await fs.chmod(unreadable, 0o000);
    try {
      await expectCode(copyTree(unreadable, path.join(root, "blocked-copy.txt"), { concurrency: 1 }), "access");
    } finally {
      await fs.chmod(unreadable, 0o600);
    }
  }],
  ["reports a stat failure for a link loop and skips a dangling entry", async (root: string): Promise<void> => {
    const looping: string = path.join(root, "looping");
    await fs.mkdir(looping);
    await makeLink(root, "looping/loop", "loop");
    await expectCode(walkAll(looping, { followSymlinks: true }), "access");
    const dangling: string = path.join(root, "dangling");
    await fs.mkdir(dangling);
    await makeLink(root, "dangling/gone", "missing");
    expect(await names(dangling, { recursive: true, followSymlinks: true })).toEqual([]);
  }],
] satisfies readonly Case[];

const ID_RESOLUTION = caseRows([
  ["resolves numeric and named ids", async (): Promise<void> => {
    const user = os.userInfo();
    const lookups: readonly [string, (value: string) => Promise<number>, number][] = [
      ["1000", resolveUid, 1000],
      ["1000", resolveGid, 1000],
      [user.username, resolveUid, user.uid],
      [String(user.gid), resolveGid, user.gid],
      [await lookupGroup(user.gid), resolveGid, user.gid],
    ];
    for (const [value, resolve, expected] of lookups) expect(await resolve(value)).toBe(expected);
    const invalid: readonly [(value: string) => Promise<number>, string][] = [
      [resolveUid, "definitely-not-a-user"],
      [resolveGid, "definitely-not-a-group"],
    ];
    for (const [resolve, value] of invalid) await expectCode(resolve(value), "invalid");
  }],
]);

const METADATA_HELPERS = [
  ["looks up users, groups and names", async (): Promise<void> => {
    const lookups: readonly [(id: number) => Promise<string>, number, (value: string) => void][] = [
      [lookupUser, process.getuid?.() ?? 0, (value: string): void => { expect(value).toBeTruthy(); }],
      [lookupUser, 999999, (value: string): void => { expect(value).toBe("999999"); }],
      [lookupGroup, process.getgid?.() ?? 0, (value: string): void => { expect(value).toBeTruthy(); }],
      [lookupGroup, 999999, (value: string): void => { expect(value).toBe("999999"); }],
    ];
    for (const [lookup, id, check] of lookups) check(await lookup(id));
  }],
  ["formats dates, types and modes", async (root: string): Promise<void> => {
    await fs.writeFile(path.join(root, "a"), "x");
    expect(formatDate(new Date())).toMatch(/\w{3} [ \d]\d \d{2}:\d{2}/);
    expect(formatDate(new Date("2024-01-05T09:07:00"), new Date("2024-01-06T00:00:00"))).toBe("Jan  5 09:07");
    expect(formatDate(new Date("2000-01-01T00:00:00Z"))).toContain("2000");
    await makeLink(root, "link", path.join(root, "a"));
    const typed: readonly [string, string][] = [["a", "regular file"], [".", "directory"], ["link", "symbolic link"]];
    for (const [relative, expected] of typed) expect(typeName(await fs.lstat(path.join(root, relative)))).toBe(expected);
    expect(modeString(await fs.lstat(path.join(root, "a")))).toMatch(/^-/);
    expect(num(5)).toBe(5);
    expect(num(5n)).toBe(5);
    const unknown: Parameters<typeof typeName>[0] = {
      isDirectory: (): boolean => false, isSymbolicLink: (): boolean => false, isFile: (): boolean => false,
      isFIFO: (): boolean => false, isSocket: (): boolean => false,
      isCharacterDevice: (): boolean => false, isBlockDevice: (): boolean => false,
    } as unknown as Parameters<typeof typeName>[0];
    expect(typeName(unknown)).toBe("unknown");
  }],
  ["detects sockets, fifos and subpaths", async (root: string): Promise<void> => {
    const fifo: string = path.join(root, "fifo-type");
    await execFileAsync("mkfifo", [fifo]);
    expect(typeName(await fs.lstat(fifo))).toBe("fifo");
    const socketPath: string = path.join(root, "sock");
    const server: net.Server = net.createServer();
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void): net.Server => server.listen(socketPath, resolve));
    expect(typeName(await fs.lstat(socketPath))).toBe("socket");
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void): net.Server => server.close((): void => resolve()));
    expect(isSubpath(root, path.join(root, "a"))).toBe(true);
    expect(isSubpath(root, path.join(root, "../a"))).toBe(false);
    expect(isExists(Object.assign(new Error("x"), { code: "EEXIST" }))).toBe(true);
    expect(isExists(new Error("x"))).toBe(false);
  }],
] satisfies readonly Case[];

const GROUPS: readonly Group[] = [
  { name: "fsutil walk and copy", cases: WALK_AND_COPY },
  { name: "fsutil id resolution", cases: ID_RESOLUTION },
  { name: "fsutil metadata helpers", cases: METADATA_HELPERS },
];

describe.each(GROUPS)("$name", (group: Group) : void => {
  for (const [name, run] of group.cases) it(name, () : Promise<void> => runCase(run));
});
