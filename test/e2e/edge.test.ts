import { expect } from "vitest";
import * as tar from "tar-stream";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import * as net from "node:net";
import { execFile } from "node:child_process";
import { Sandbox } from "../../src/core/sandbox.js";
import type { ToolSpec } from "../../src/core/types.js";
import { arTool } from "../../src/tools/ar.js";
import { chownTool } from "../../src/tools/chown.js";
import { cpTool } from "../../src/tools/cp.js";
import { encode as encodeCpio, type Entry as CpioEntry } from "../../src/tools/cpio-format.js";
import { cpioTool } from "../../src/tools/cpio.js";
import { cutTool } from "../../src/tools/cut.js";
import { ddTool } from "../../src/tools/dd.js";
import { diffTool } from "../../src/tools/diff.js";
import { duTool } from "../../src/tools/du.js";
import { findTool } from "../../src/tools/find.js";
import { gzipTool } from "../../src/tools/gzip.js";
import { lnTool } from "../../src/tools/ln.js";
import { mvTool } from "../../src/tools/mv.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { readlinkTool } from "../../src/tools/readlink.js";
import { sedTool } from "../../src/tools/sed.js";
import { statTool } from "../../src/tools/stat.js";
import { tarTool } from "../../src/tools/tar.js";
import { touchTool } from "../../src/tools/touch.js";
import { trTool } from "../../src/tools/tr.js";
import { trashTool } from "../../src/tools/trash.js";
import { uniqTool } from "../../src/tools/uniq.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import { defineToolCases, toolCase, type AnySpec, type CaseContext, type ToolCase } from "../cases.js";
import { bufferStream, makeSandbox, pathExists, runSpec, type RunSpecOptions, type RunSpecResult } from "../helpers.js";
import { runtimeCleanups, runtimeEnv, runtimeRoots } from "../setup-runtime.js";

/** Fixture entry: file content, a directory, or a symbolic link target. */
type Fixture = string | Buffer | null | { readonly link: string };

/** Fixture entries keyed by sandbox-relative path. */
type Fixtures = Readonly<Record<string, Fixture>>;

/** One expected failing call with its stable error code. */
type ErrnoCase = readonly [AnySpec, unknown, string];

/** Cross-device move destination for this process. */
const MOVED: string = path.join(os.tmpdir(), `fs-plugin-moved-${process.pid}`);

/** Cross-device trash data directory for this process. */
const TRASH_DATA: string = path.join(os.tmpdir(), `fs-plugin-trash-${process.pid}`);

/**
 * Creates an empty sandbox for one case.
 *
 * @returns The fixture context.
 */
const setup = async (): Promise<CaseContext> => makeSandbox();

/**
 * Creates a sandbox rooted on another filesystem for one case.
 *
 * @returns The fixture context.
 */
async function shmSetup(): Promise<CaseContext> {
  const root: string = await fs.mkdtemp("/dev/shm/fs-plugin-test-");
  runtimeRoots().push(root);
  const sb: Sandbox = await Sandbox.create(root);
  return { root, sb };
}

/**
 * Writes fixture entries below a sandbox root.
 *
 * @param root - Sandbox root.
 * @param entries - Relative paths mapped to fixture entries.
 * @returns Resolves once every entry exists.
 */
async function seed(root: string, entries: Fixtures): Promise<void> {
  for (const [name, value] of Object.entries(entries)) {
    const target: string = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    if (value === null) await fs.mkdir(target, { recursive: true });
    else if (typeof value === "string" || Buffer.isBuffer(value)) await fs.writeFile(target, value);
    else await fs.symlink(value.link, target);
  }
}

/**
 * Asserts that a tool run rejects with a stable error code.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param sb - Target sandbox.
 * @param code - Expected stable error code.
 * @param options - Optional run options.
 * @returns Resolves when the rejection matches.
 */
async function fails<I>(spec: ToolSpec<I>, input: unknown, sb: Sandbox, code: string, options: RunSpecOptions = {}): Promise<void> {
  await expect(runSpec(spec, input, sb, options)).rejects.toMatchObject({ code });
}

/**
 * Asserts that every listed call rejects with its expected code.
 *
 * @param sb - Target sandbox.
 * @param cases - Tool, raw input and expected code triples.
 * @returns Resolves once every rejection matches.
 */
async function failAll(sb: Sandbox, cases: readonly ErrnoCase[]): Promise<void> {
  for (const [spec, input, code] of cases) await fails(spec, input, sb, code);
}

/**
 * Returns the text written to stdout by a run.
 *
 * @param run - Completed tool run.
 * @returns Decoded stdout.
 */
const stdoutOf = <I>(run: RunSpecResult<I>): string => run.result.stdout.toString();

/**
 * Builds a tar stream from header and body pairs.
 *
 * Each pair is one tar header plus its optional file body.
 *
 * @param entries - Archive members.
 * @returns The tar bytes.
 */
async function tarBytes(entries: readonly (readonly [Partial<tar.Header> & { name: string }, string?])[]): Promise<Buffer> {
  const pack: tar.Pack = tar.pack();
  for (const [header, body] of entries) {
    if (body === undefined) pack.entry(header);
    else pack.entry(header, body);
  }
  pack.finalize();
  const chunks: Buffer[] = [];
  for await (const chunk of pack) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Fixture tree shared by the diff edge cases. */
const DIFF_FIXTURE: Readonly<Record<string, Fixture>> = {
  "left/sub/a": "one\n",
  "right/sub/a": "two\n",
  "left/sub/mixed": null,
  "right/sub/mixed": "not a dir",
  case1: "ABC",
  case2: "abc",
  bin1: Buffer.from([0, 1]),
  bin2: Buffer.from([0, 2]),
  single: "x",
};

/** Diff table. */
const DIFF_CASES: readonly ToolCase[] = [
  toolCase("covers directories, ignores, binary and brief modes", diffTool, { left: "left", right: "right", recursive: true }, {
    before: ({ root }) => seed(root, DIFF_FIXTURE),
    check: async (result, { sb }) => {
      expect(stdoutOf(result)).toContain("left/sub/a");
      expect(stdoutOf(result)).toContain("directory");
      await expect(runSpec(diffTool, { left: "left", right: "right" }, sb)).resolves.toBeTruthy();
      expect((await runSpec(diffTool, { left: "left/sub/a", right: "right/sub/a", ignoreWhitespace: true }, sb)).result.exitCode).toBe(1);
      expect((await runSpec(diffTool, { left: "case1", right: "case2", ignoreCase: true }, sb)).result.exitCode).toBe(0);
      expect(stdoutOf(await runSpec(diffTool, { left: "bin1", right: "bin2" }, sb))).toContain("Binary files");
      expect(stdoutOf(await runSpec(diffTool, { left: "left", right: "single", recursive: true }, sb))).toContain("directory");
    },
  }),
  toolCase("covers excluded directory names", diffTool, { left: "a", right: "b", recursive: true, exclude: ["*.log"] }, {
    before: ({ root }) => seed(root, { "a/skip.log": "a", "b/skip.log": "b" }),
    stdoutEquals: "",
  }),
];

/** Cross-device table. */
const MOVED_CASES = [
  toolCase("falls back to copy-and-remove across filesystems", mvTool, { sources: ["a"], destination: MOVED }, {
    before: async ({ root }) => {
      runtimeRoots().push(MOVED);
      await fs.rm(MOVED, { force: true });
      await seed(root, { a: "a" });
    },
    check: async (_result, { root }) => {
      expect(await pathExists(path.join(root, "a"))).toBe(false);
      expect(await fs.readFile(MOVED, "utf8")).toBe("a");
      await fs.rm(MOVED, { force: true });
    },
  }),
  toolCase("reports cross-device trash failures", trashTool, { paths: ["a"] }, {
    before: async ({ root }) => {
      runtimeRoots().push(TRASH_DATA);
      await fs.rm(TRASH_DATA, { recursive: true, force: true });
      runtimeEnv().XDG_DATA_HOME = TRASH_DATA;
      await seed(root, { a: "a" });
    },
    error: "cross-device",
  }),
] satisfies readonly ToolCase[];

/** Archive table. */
const ARCHIVE_CASES: ToolCase[] = [
  toolCase("covers tar verbose, exclude, strip and symlinks", tarTool, { mode: "list", archive: "a.tar" }, {
    before: async ({ root, sb }) => {
      await seed(root, { "dir/sub/a": "a", "dir/sub/skip.log": "x", "dir/link": { link: "sub/a" } });
      expect(stdoutOf(await runSpec(tarTool, { mode: "create", archive: "a.tar", paths: ["dir"], exclude: ["*.log"], verbose: true }, sb))).toContain("dir/sub/a");
    },
    check: async (result, { root, sb }) => {
      expect(stdoutOf(result)).not.toContain("skip.log");
      await fs.mkdir(path.join(root, "out"));
      await runSpec(tarTool, { mode: "extract", archive: "a.tar", directory: "out", stripComponents: 1 }, sb);
      expect(await pathExists(path.join(root, "out/sub/a"))).toBe(true);
      expect((await fs.lstat(path.join(root, "out/link"))).isSymbolicLink()).toBe(true);
    },
  }),
  toolCase("rejects tar path traversal and symlink escapes", tarTool, { mode: "extract", archive: "link.tar" }, {
    error: "archive",
    before: async ({ root, sb }) => {
      await Promise.all([
        fs.writeFile(path.join(root, "evil.tar"), await tarBytes([[{ name: "../evil" }, "x"]])),
        fs.writeFile(path.join(root, "link.tar"), await tarBytes([[{ name: "link", type: "symlink", linkname: "/etc/passwd" }]])),
      ]);
      await fails(tarTool, { mode: "extract", archive: "evil.tar" }, sb, "archive");
    },
  }),
  toolCase("covers zip symlinks and lazy list extraction", unzipTool, { archive: "a.zip", mode: "list" }, {
    before: async ({ root, sb }) => {
      await seed(root, { "dir/a": "a", "dir/link": { link: "a" } });
      await runSpec(zipTool, { archive: "a.zip", paths: ["dir"] }, sb);
    },
    check: async (_result, { root, sb }) => {
      await fs.mkdir(path.join(root, "out"));
      await runSpec(unzipTool, { archive: "a.zip", directory: "out" }, sb);
      expect((await fs.lstat(path.join(root, "out/dir/link"))).isSymbolicLink()).toBe(true);
      await fs.writeFile(path.join(root, "bad.zip"), "not zip");
      await expect(runSpec(unzipTool, { archive: "bad.zip", mode: "list" }, sb)).rejects.toBeTruthy();
    },
    stdoutContains: "dir/link",
  }),
];

/** Misc table. */
const MISC_CASES: readonly ToolCase[] = [
  toolCase("covers mv, ln, readlink, pipe, sed and uniq errors", pipeTool, { stages: [{ tool: "hash" }] }, {
    error: "invalid",
    before: async ({ root, sb }) => {
      await seed(root, { a: "a", broken: { link: "missing" } });
      await failAll(sb, [
        [lnTool, { sources: ["a"], destination: "a" }, "exists"],
        [uniqTool, { repeated: true }, "invalid"],
      ]);
      await failAll(sb, [
        [lnTool, { sources: ["missing"], destination: "x" }, "not-found"],
        [readlinkTool, { paths: ["broken"], mode: "existing" }, "not-found"],
      ]);
      await expect(runSpec(sedTool, { script: "s/a/b" }, sb)).rejects.toBeTruthy();
    },
  }),
  toolCase("covers cut, tr, gzip and du branches", findTool, { type: "f", paths: ["a"] }, {
    stdoutContains: "a",
    before: async ({ root, sb }) => {
      await seed(root, { a: "a" });
      await fails(cutTool, { fields: "" }, sb, "invalid", { stdin: bufferStream("x") });
      await fails(trTool, { set1: "\\" }, sb, "invalid", { stdin: bufferStream("x") });
      await runSpec(gzipTool, { paths: ["a"], stdout: true, force: true }, sb);
      expect(stdoutOf(await runSpec(duTool, { paths: ["a"], total: true, all: true }, sb))).toContain("total");
    },
  }),
  toolCase("covers touch timestamp variants and stat unknown tokens", statTool, { paths: ["a"], format: "%q" }, {
    stdoutContains: "%q",
    before: async ({ root, sb }) => {
      const file: string = path.join(root, "a");
      await seed(root, { a: "a" });
      await runSpec(touchTool, { paths: ["a"], timestamp: "0102030405" }, sb);
      await runSpec(touchTool, { paths: ["a"], timestamp: "200102030405.06" }, sb);
      await runSpec(touchTool, { paths: ["a"], timestamp: "6901010000" }, sb);
      expect((await fs.stat(file)).mtime.getFullYear()).toBe(1969);
      await runSpec(touchTool, { paths: ["a"], timestamp: "6801010000" }, sb);
      expect((await fs.stat(file)).mtime.getFullYear()).toBe(2068);
      await runSpec(touchTool, { paths: ["a"], timestamp: "01020304" }, sb);
      expect((await fs.stat(file)).mtime.getFullYear()).toBe(new Date().getFullYear());
    },
  }),
];

/** Long cpio payload size. */
const CPIO_LONG_SIZE: number = 5000;

/** Errno table. */
const ERRNO_CASES: readonly ToolCase[] = [
  toolCase("maps archive read, member and extraction failures", arTool, { mode: "create", archive: "nested.ar", paths: ["a\\b"] }, {
    before: async ({ root, sb }) => {
      await seed(root, { dir: null, a: "x", "a\\b": "payload" });
      await failAll(sb, [[arTool, { mode: "list", archive: "dir" }, "not-file"], [cpioTool, { mode: "list", archive: "dir" }, "not-file"]]);
    },
    check: async (_result, { root, sb }) => {
      await seed(root, { secret: "x" });
      runtimeCleanups().push(async () => {
        await fs.chmod(path.join(root, "secret"), 0o600);
      });
      await fs.chmod(path.join(root, "secret"), 0o000);
      await fails(arTool, { mode: "create", archive: "secret.ar", paths: ["secret"] }, sb, "access");
      await fs.chmod(path.join(root, "secret"), 0o600);
      const entries: readonly CpioEntry[] = [{ name: "link", mode: 0o120777, uid: 0, gid: 0, mtime: 0, data: Buffer.from("a".repeat(CPIO_LONG_SIZE)) }];
      await fs.writeFile(path.join(root, "long.cpio"), encodeCpio(entries));
      await runSpec(cpioTool, { mode: "create", archive: "nested.cpio", paths: ["a\\b"] }, sb);
      await failAll(sb, [
        [arTool, { mode: "extract", archive: "nested.ar" }, "exists"],
        [cpioTool, { mode: "extract", archive: "nested.cpio" }, "exists"],
        [cpioTool, { mode: "extract", archive: "long.cpio" }, "io"],
      ]);
    },
  }),
  toolCase("rethrows a non-missing symlink referent error", cpTool, { sources: ["loop"], destination: "copy", archive: true }, {
    error: "access",
    before: ({ root }) => seed(root, { loop: { link: "loop" }, src: "x" }),
  }),
  toolCase("maps a directory input read failure", ddTool, { input: "dir", output: "out.bin" }, {
    before: ({ root }) => seed(root, { dir: null }),
    error: "not-file",
  }),
  toolCase("maps an unreadable diff input and reports one-sided entries", diffTool, { left: "left", right: "right", recursive: true }, {
    before: async ({ root, sb }) => {
      await seed(root, { open: "a", locked: "b" });
      await fs.chmod(path.join(root, "locked"), 0o000);
      try {
        await fails(diffTool, { left: "open", right: "locked" }, sb, "access");
      } finally {
        await fs.chmod(path.join(root, "locked"), 0o600);
      }
      await seed(root, { "left/only-left": "a", "right/only-right": "b" });
    },
    check: async (result, { root }) => {
      expect(stdoutOf(result)).toContain(`Only in ${path.join(root, "left")}: only-left`);
      expect(stdoutOf(result)).toContain(`Only in ${path.join(root, "right")}: only-right`);
    },
  }),
  toolCase("dedupes hard links and stays on one filesystem", duTool, { paths: ["."], follow: true, oneFileSystem: true }, {
    before: async ({ root, sb }) => {
      await seed(root, { "tree/a": "x".repeat(5000) });
      await fs.link(path.join(root, "tree/a"), path.join(root, "tree/b"));
      const rows: string[] = stdoutOf(await runSpec(duTool, { paths: ["."], all: true }, sb)).trim().split("\n")
        .filter((line: string) : boolean => line.endsWith(path.join(root, "tree/a")) || line.endsWith(path.join(root, "tree/b")));
      expect(rows).toHaveLength(2);
      expect(rows.filter((line: string) : boolean => line.startsWith("0\t"))).toHaveLength(1);
      const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-du-");
      runtimeRoots().push(shm);
      await seed(shm, { far: "z" });
      await fs.symlink(shm, path.join(root, "mnt"));
    },
    check: async (result, { root, sb }) => {
      const across: string = stdoutOf(await runSpec(duTool, { paths: ["."], follow: true }, sb));
      expect(across).toContain(path.join(root, "mnt"));
      expect(stdoutOf(result).includes(path.join(root, "mnt"))).toBe(false);
    },
  }),
  toolCase("covers default paths, shallow roots and special file types", findTool, { paths: ["."], type: "l" }, {
    metadata: { found: 1 },
    before: async ({ root, sb }) => {
      await seed(root, { "a.txt": "a", "b.txt": "b" });
      expect((await runSpec(findTool, { name: "*.txt" }, sb)).result.metadata.found).toBe(2);
      expect((await runSpec(findTool, { paths: ["."], maxDepth: 0, name: "a.txt" }, sb)).result.metadata.found).toBe(0);
      expect((await runSpec(findTool, { paths: ["a.txt"], name: "b.txt" }, sb)).result.metadata.found).toBe(0);
      const fifo: string = path.join(root, "pipe");
      await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
        execFile("mkfifo", [fifo], (error: Error | null) : void => (error === null ? resolve() : reject(error)));
      });
      expect((await runSpec(findTool, { paths: ["."], type: "p" }, sb)).result.metadata.found).toBe(1);
      const socket: string = path.join(root, "sock");
      const server: net.Server = net.createServer();
      const listening: Promise<void> = new Promise<void>((resolve: () => void) : net.Server => server.listen(socket, resolve));
      await listening;
      try {
        expect((await runSpec(findTool, { paths: ["."], type: "s" }, sb)).result.metadata.found).toBe(1);
      } finally {
        await new Promise<void>((resolve: () => void) : net.Server => server.close(() : void => resolve()));
      }
      await fs.symlink("a.txt", path.join(root, "link"));
    },
  }),
  toolCase("maps an ownership change failure", chownTool, { paths: ["owned"], uid: 0 }, {
    error: "access",
    before: ({ root }) => seed(root, { owned: "x" }),
  }),
];

/** Every table with the fixture factory it needs. */
const TABLES: readonly (readonly [string, () => Promise<CaseContext>, readonly ToolCase[]])[] = [
  ["diff edge cases", setup, DIFF_CASES],
  ["mv and trash cross-device paths", shmSetup, MOVED_CASES],
  ["archive edge cases", setup, [...ARCHIVE_CASES]],
  ["misc edge cases", setup, MISC_CASES],
  ["tool errno coverage", setup, ERRNO_CASES],
];
for (const [title, factory, rows] of TABLES) defineToolCases(title, factory, rows);
