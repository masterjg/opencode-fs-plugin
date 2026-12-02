import { afterEach, describe, expect, it } from "vitest";
import * as tar from "tar-stream";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import * as net from "node:net";
import { execFile } from "node:child_process";
import { Sandbox } from "../../src/core/sandbox.js";
import { arTool } from "../../src/tools/ar.js";
import { chownTool } from "../../src/tools/chown.js";
import { cpTool } from "../../src/tools/cp.js";
import { encode as encodeCpio } from "../../src/tools/cpio-format.js";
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
import { bufferStream, makeRoot, pathExists, runSpec } from "../helpers.js";

const roots: string[] = [];
const originalDataHome: string | undefined = process.env.XDG_DATA_HOME;

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
  if (originalDataHome === undefined) delete process.env.XDG_DATA_HOME;
  else process.env.XDG_DATA_HOME = originalDataHome;
});

/**
 * Creates an empty sandbox.
 *
 * @returns {Promise<{ root: string; sb: Sandbox }>}
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

describe("diff edge cases", () : void => {
  it("covers directories, ignores, binary and brief modes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "left/sub"), { recursive: true });
    await fs.mkdir(path.join(root, "right/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "left/sub/a"), "one\n");
    await fs.writeFile(path.join(root, "right/sub/a"), "two\n");
    await fs.mkdir(path.join(root, "left/sub/mixed"));
    await fs.writeFile(path.join(root, "right/sub/mixed"), "not a dir");
    const recursive: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "left",
        right: "right",
        recursive: true,
      },
      sb,
    );
    expect(recursive.result.stdout.toString()).toContain("left/sub/a");
    expect(recursive.result.stdout.toString()).toContain("directory");
    await expect(runSpec(
      diffTool,
      { left: "left", right: "right" },
      sb,
    ),
    ).resolves.toBeTruthy();
    const ignored: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "left/sub/a",
        right: "right/sub/a",
        ignoreWhitespace: true,
      },
      sb,
    );
    expect(ignored.result.exitCode).toBe(1);
    await fs.writeFile(path.join(root, "case1"), "ABC");
    await fs.writeFile(path.join(root, "case2"), "abc");
    const folded: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "case1",
        right: "case2",
        ignoreCase: true,
      },
      sb,
    );
    expect(folded.result.exitCode).toBe(0);
    await fs.writeFile(path.join(root, "bin1"), Buffer.from([0, 1]));
    await fs.writeFile(path.join(root, "bin2"), Buffer.from([0, 2]));
    const binary: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      { left: "bin1", right: "bin2" },
      sb,
    );
    expect(binary.result.stdout.toString()).toContain("Binary files");
    await fs.writeFile(path.join(root, "single"), "x");
    const mixed: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "left",
        right: "single",
        recursive: true,
      },
      sb,
    );
    expect(mixed.result.stdout.toString()).toContain("directory");
  });

  it("covers excluded directory names", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "a"));
    await fs.mkdir(path.join(root, "b"));
    await fs.writeFile(path.join(root, "a/skip.log"), "a");
    await fs.writeFile(path.join(root, "b/skip.log"), "b");
    const result: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "a",
        right: "b",
        recursive: true,
        exclude: ["*.log"],
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("");
  });
});

describe("mv and trash cross-device paths", () : void => {
  it("falls back to copy-and-remove across filesystems", async () : Promise<void> => {
    const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-test-");
    roots.push(shm);
    const sb: Sandbox = await Sandbox.create(shm);
    await fs.writeFile(path.join(shm, "a"), "a");
    const destination: string = path.join(os.tmpdir(), `fs-plugin-moved-${Date.now()}`);
    roots.push(destination);
    await runSpec(
      mvTool,
      { sources: ["a"], destination },
      sb,
    );
    expect(await pathExists(path.join(shm, "a"))).toBe(false);
    expect(await fs.readFile(destination, "utf8")).toBe("a");
    await fs.rm(destination, { force: true });
  });

  it("reports cross-device trash failures", async () : Promise<void> => {
    const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-test-");
    roots.push(shm);
    const sb: Sandbox = await Sandbox.create(shm);
    process.env.XDG_DATA_HOME = path.join(os.tmpdir(), `fs-plugin-trash-${Date.now()}`);
    roots.push(process.env.XDG_DATA_HOME);
    await fs.writeFile(path.join(shm, "a"), "a");
    await expect(runSpec(
      trashTool,
      { paths: ["a"] },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "cross-device",
    });
  });
});

describe("archive edge cases", () : void => {
  it("covers tar verbose, exclude, strip and symlinks", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "dir/sub/a"), "a");
    await fs.writeFile(path.join(root, "dir/sub/skip.log"), "x");
    await fs.symlink("sub/a", path.join(root, "dir/link"));
    const created: RunSpecResult<{ directory?: string; paths?: string[]; verbose?: boolean; input?: string; member?: string; exclude?: string[]; gzip?: boolean; stripComponents?: number; mode: "list" | "create" | "extract"; archive: string; }> = await runSpec(
      tarTool,
      {
        mode: "create",
        archive: "a.tar",
        paths: ["dir"],
        exclude: ["*.log"],
        verbose: true,
      },
      sb,
    );
    expect(created.result.stdout.toString()).toContain("dir/sub/a");
    const list: RunSpecResult<{ directory?: string; paths?: string[]; verbose?: boolean; input?: string; member?: string; exclude?: string[]; gzip?: boolean; stripComponents?: number; mode: "list" | "create" | "extract"; archive: string; }> = await runSpec(
      tarTool,
      { mode: "list", archive: "a.tar" },
      sb,
    );
    expect(list.result.stdout.toString()).not.toContain("skip.log");
    await fs.mkdir(path.join(root, "out"));
    await runSpec(
      tarTool,
      {
        mode: "extract",
        archive: "a.tar",
        directory: "out",
        stripComponents: 1,
      },
      sb,
    );
    expect(await pathExists(path.join(root, "out/sub/a"))).toBe(true);
    expect((await fs.lstat(path.join(root, "out/link"))).isSymbolicLink()).toBe(true);
  });

  it("rejects tar path traversal and symlink escapes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const pack: tar.Pack = tar.pack();
    pack.entry({ name: "../evil" }, "x");
    pack.finalize();
    const chunks: Buffer[] = [];
    for await (const chunk of pack) chunks.push(chunk);
    await fs.writeFile(path.join(root, "evil.tar"), Buffer.concat(chunks));
    await expect(runSpec(
      tarTool,
      { mode: "extract", archive: "evil.tar" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "archive",
    });

    const linkPack: tar.Pack = tar.pack();
    linkPack.entry({
      name: "link",
      type: "symlink",
      linkname: "/etc/passwd",
    });
    linkPack.finalize();
    const linkChunks: Buffer[] = [];
    for await (const chunk of linkPack) linkChunks.push(chunk);
    await fs.writeFile(path.join(root, "link.tar"), Buffer.concat(linkChunks));
    await expect(runSpec(
      tarTool,
      { mode: "extract", archive: "link.tar" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "archive",
    });
  });

  it("covers zip symlinks and lazy list extraction", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir"));
    await fs.writeFile(path.join(root, "dir/a"), "a");
    await fs.symlink("a", path.join(root, "dir/link"));
    await runSpec(
      zipTool,
      { archive: "a.zip", paths: ["dir"] },
      sb,
    );
    const list: RunSpecResult<{ directory?: string; mode?: "list" | "extract"; overwrite?: boolean; noOverwrite?: boolean; archive: string; }> = await runSpec(
      unzipTool,
      { archive: "a.zip", mode: "list" },
      sb,
    );
    expect(list.result.stdout.toString()).toContain("dir/link");
    await fs.mkdir(path.join(root, "out"));
    await runSpec(
      unzipTool,
      { archive: "a.zip", directory: "out" },
      sb,
    );
    expect((await fs.lstat(path.join(root, "out/dir/link"))).isSymbolicLink()).toBe(true);
    await fs.writeFile(path.join(root, "bad.zip"), "not zip");
    await expect(runSpec(
      unzipTool,
      { archive: "bad.zip", mode: "list" },
      sb,
    ),
    ).rejects.toBeTruthy();
  });
});

describe("misc edge cases", () : void => {
  it("covers touch timestamp variants and stat unknown tokens", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await runSpec(
      touchTool,
      { paths: ["a"], timestamp: "0102030405" },
      sb,
    );
    await runSpec(
      touchTool,
      { paths: ["a"], timestamp: "200102030405.06" },
      sb,
    );
    await runSpec(
      touchTool,
      { paths: ["a"], timestamp: "6901010000" },
      sb,
    );
    expect((await fs.stat(path.join(root, "a"))).mtime.getFullYear()).toBe(1969);
    await runSpec(
      touchTool,
      { paths: ["a"], timestamp: "6801010000" },
      sb,
    );
    expect((await fs.stat(path.join(root, "a"))).mtime.getFullYear()).toBe(2068);
    await runSpec(
      touchTool,
      { paths: ["a"], timestamp: "01020304" },
      sb,
    );
    expect((await fs.stat(path.join(root, "a"))).mtime.getFullYear()).toBe(new Date().getFullYear());
    const stat: RunSpecResult<{ paths?: string[]; path?: string; follow?: boolean; format?: string; terse?: boolean; filesystem?: boolean; }> = await runSpec(
      statTool,
      { paths: ["a"], format: "%q" },
      sb,
    );
    expect(stat.result.stdout.toString()).toContain("%q");
  });

  it("covers mv, ln, readlink, pipe, sed and uniq errors", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await expect(runSpec(
      lnTool,
      { sources: ["a"], destination: "a" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "exists",
    });
    await expect(runSpec(
      lnTool,
      { sources: ["missing"], destination: "x" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "not-found",
    });
    await fs.symlink("missing", path.join(root, "broken"));
    await expect(runSpec(
      readlinkTool,
      { paths: ["broken"], mode: "existing" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "not-found",
    });
    await expect(runSpec(
      pipeTool,
      { stages: [{ tool: "hash" }] },
      sb,
    ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(runSpec(
      sedTool,
      { script: "s/a/b" },
      sb,
    ),
    ).rejects.toBeTruthy();
    await expect(runSpec(
      uniqTool,
      { repeated: true },
      sb,
    ),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("covers cut, tr, gzip and du branches", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await expect(runSpec(
      cutTool,
      { fields: "" },
      sb,
      { stdin: bufferStream("x") },
    ),
    ).rejects.toMatchObject({
      code: "invalid",
    });
    await expect(runSpec(
      trTool,
      { set1: "\\" },
      sb,
      { stdin: bufferStream("x") },
    ),
    ).rejects.toMatchObject({
      code: "invalid",
    });
    await runSpec(
      gzipTool,
      {
        paths: ["a"],
        stdout: true,
        force: true,
      },
      sb,
    );
    const du: RunSpecResult<{ paths?: string[]; follow?: boolean; human?: boolean; all?: boolean; summarize?: boolean; total?: boolean; maxDepth?: number; oneFileSystem?: boolean; }> = await runSpec(
      duTool,
      {
        paths: ["a"],
        total: true,
        all: true,
      },
      sb,
    );
    expect(du.result.stdout.toString()).toContain("total");
    const find: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["a"], type: "f" },
      sb,
    );
    expect(find.result.stdout.toString()).toContain("a");
  });
});

describe("tool errno coverage", () : void => {
  it("maps archive read, member and extraction failures", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir"));
    await expect(runSpec(
      arTool,
      {
        mode: "list",
        archive: "dir",
      },
      sb,
    )).rejects.toMatchObject({ code: "not-file" });
    await expect(runSpec(
      cpioTool,
      {
        mode: "list",
        archive: "dir",
      },
      sb,
    )).rejects.toMatchObject({ code: "not-file" });

    await fs.writeFile(path.join(root, "secret"), "x");
    await fs.chmod(path.join(root, "secret"), 0o000);
    try {
      await expect(runSpec(
        arTool,
        {
          mode: "create",
          archive: "secret.ar",
          paths: ["secret"],
        },
        sb,
      )).rejects.toMatchObject({ code: "access" });
    } finally {
      await fs.chmod(path.join(root, "secret"), 0o600);
    }

    await fs.writeFile(path.join(root, "a"), "x");
    await fs.writeFile(path.join(root, "a\\b"), "payload");
    await runSpec(
      arTool,
      {
        mode: "create",
        archive: "nested.ar",
        paths: ["a\\b"],
      },
      sb,
    );
    await expect(runSpec(
      arTool,
      {
        mode: "extract",
        archive: "nested.ar",
      },
      sb,
    )).rejects.toMatchObject({ code: "exists" });
    await runSpec(
      cpioTool,
      {
        mode: "create",
        archive: "nested.cpio",
        paths: ["a\\b"],
      },
      sb,
    );
    await expect(runSpec(
      cpioTool,
      {
        mode: "extract",
        archive: "nested.cpio",
      },
      sb,
    )).rejects.toMatchObject({ code: "exists" });

    const entries: { name: string; mode: number; uid: number; gid: number; mtime: number; data: Buffer }[] = [{
      name: "link",
      mode: 0o120777,
      uid: 0,
      gid: 0,
      mtime: 0,
      data: Buffer.from("a".repeat(5000)),
    }];
    await fs.writeFile(path.join(root, "long.cpio"), encodeCpio(entries));
    await expect(runSpec(
      cpioTool,
      {
        mode: "extract",
        archive: "long.cpio",
      },
      sb,
    )).rejects.toMatchObject({ code: "io" });
  });

  it("rethrows a non-missing symlink referent error", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.symlink("loop", path.join(root, "loop"));
    await fs.writeFile(path.join(root, "src"), "x");
    await expect(runSpec(
      cpTool,
      {
        sources: ["loop"],
        destination: "copy",
        archive: true,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });

  it("maps a directory input read failure", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir"));
    await expect(runSpec(
      ddTool,
      {
        input: "dir",
        output: "out.bin",
      },
      sb,
    )).rejects.toMatchObject({ code: "not-file" });
  });

  it("maps an unreadable diff input and reports one-sided entries", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "open"), "a");
    await fs.writeFile(path.join(root, "locked"), "b");
    await fs.chmod(path.join(root, "locked"), 0o000);
    try {
      await expect(runSpec(
        diffTool,
        {
          left: "open",
          right: "locked",
        },
        sb,
      )).rejects.toMatchObject({ code: "access" });
    } finally {
      await fs.chmod(path.join(root, "locked"), 0o600);
    }

    await fs.mkdir(path.join(root, "left"));
    await fs.mkdir(path.join(root, "right"));
    await fs.writeFile(path.join(root, "left/only-left"), "a");
    await fs.writeFile(path.join(root, "right/only-right"), "b");
    const result: RunSpecResult<{ recursive?: boolean; left: string; right: string }> = await runSpec(
      diffTool,
      {
        left: "left",
        right: "right",
        recursive: true,
      },
      sb,
    );
    expect(result.result.stdout.toString()).toContain(`Only in ${path.join(root, "left")}: only-left`);
    expect(result.result.stdout.toString()).toContain(`Only in ${path.join(root, "right")}: only-right`);
  });

  it("dedupes hard links and stays on one filesystem", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "tree"));
    await fs.writeFile(path.join(root, "tree/a"), "x".repeat(5000));
    await fs.link(path.join(root, "tree/a"), path.join(root, "tree/b"));
    const hard: RunSpecResult<{ all?: boolean; paths?: string[] }> = await runSpec(
      duTool,
      {
        paths: ["."],
        all: true,
      },
      sb,
    );
    const hardRows: string[] = hard.result.stdout.toString().trim().split("\n").filter((line: string) : boolean => line.endsWith(path.join(root, "tree/a")) || line.endsWith(path.join(root, "tree/b")));
    const zeroRows: string[] = hardRows.filter((line: string) : boolean => line.startsWith("0\t"));
    expect(hardRows).toHaveLength(2);
    expect(zeroRows).toHaveLength(1);

    const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-du-");
    roots.push(shm);
    await fs.writeFile(path.join(shm, "far"), "z");
    await fs.symlink(shm, path.join(root, "mnt"));
    const confined: RunSpecResult<{ paths?: string[]; follow?: boolean; oneFileSystem?: boolean }> = await runSpec(
      duTool,
      {
        paths: ["."],
        follow: true,
        oneFileSystem: true,
      },
      sb,
    );
    const across: RunSpecResult<{ paths?: string[]; follow?: boolean }> = await runSpec(
      duTool,
      {
        paths: ["."],
        follow: true,
      },
      sb,
    );
    expect(confined.result.stdout.toString()).not.toContain(path.join(root, "mnt"));
    expect(across.result.stdout.toString()).toContain(path.join(root, "mnt"));
  });

  it("covers default paths, shallow roots and special file types", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a.txt"), "a");
    await fs.writeFile(path.join(root, "b.txt"), "b");
    const defaults: RunSpecResult<{ name?: string; paths?: string[] }> = await runSpec(
      findTool,
      { name: "*.txt" },
      sb,
    );
    expect(defaults.result.metadata?.found).toBe(2);

    const shallow: RunSpecResult<{ name?: string; paths?: string[]; maxDepth?: number }> = await runSpec(
      findTool,
      {
        paths: ["."],
        maxDepth: 0,
        name: "a.txt",
      },
      sb,
    );
    expect(shallow.result.metadata?.found).toBe(0);

    const fileRoot: RunSpecResult<{ name?: string; paths?: string[] }> = await runSpec(
      findTool,
      {
        paths: ["a.txt"],
        name: "b.txt",
      },
      sb,
    );
    expect(fileRoot.result.metadata?.found).toBe(0);

    const fifo: string = path.join(root, "pipe");
    await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void) : void => {
      execFile(
        "mkfifo",
        [fifo],
        (error: Error | null) : void => (error === null ? resolve() : reject(error)),
      );
    });
    const fifoHit: RunSpecResult<{ paths?: string[]; type?: "p" }> = await runSpec(
      findTool,
      {
        paths: ["."],
        type: "p",
      },
      sb,
    );
    expect(fifoHit.result.metadata?.found).toBe(1);

    const socket: string = path.join(root, "sock");
    const server: net.Server = net.createServer();
    await new Promise<void>((resolve: () => void) : net.Server => server.listen(socket, resolve));
    try {
      const socketHit: RunSpecResult<{ paths?: string[]; type?: "s" }> = await runSpec(
        findTool,
        {
          paths: ["."],
          type: "s",
        },
        sb,
      );
      expect(socketHit.result.metadata?.found).toBe(1);
    } finally {
      await new Promise<void>((resolve: () => void) : net.Server => server.close(() : void => resolve()));
    }

    await fs.symlink("a.txt", path.join(root, "link"));
    const linkHit: RunSpecResult<{ paths?: string[]; type?: "l" }> = await runSpec(
      findTool,
      {
        paths: ["."],
        type: "l",
      },
      sb,
    );
    expect(linkHit.result.metadata?.found).toBe(1);
  });

  it("maps an ownership change failure", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "owned"), "x");
    await expect(runSpec(
      chownTool,
      {
        paths: ["owned"],
        uid: 0,
      },
      sb,
    )).rejects.toMatchObject({ code: "access" });
  });
});
