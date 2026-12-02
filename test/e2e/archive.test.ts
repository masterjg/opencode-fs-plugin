import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { diffTool } from "../../src/tools/diff.js";
import { gunzipTool, gzipTool } from "../../src/tools/gzip.js";
import { mktempTool } from "../../src/tools/mktemp.js";
import { tarTool } from "../../src/tools/tar.js";
import { trashTool } from "../../src/tools/trash.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import { bufferStream, makeRoot, pathExists, runSpec } from "../helpers.js";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import { runtimeEnv, runtimeRoots } from "../setup-runtime.js";

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  runtimeRoots().push(root);
  return { root, sb: await Sandbox.create(root) };
}

describe("gzip and gunzip", () : void => {
  it("round-trips files and stdin", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "hello");
    await runSpec(
      gzipTool,
      { paths: ["a"] },
      sb,
    );
    expect(await pathExists(path.join(root, "a"))).toBe(false);
    expect(await pathExists(path.join(root, "a.gz"))).toBe(true);
    await runSpec(
      gunzipTool,
      { paths: ["a.gz"] },
      sb,
    );
    expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("hello");
    expect(await pathExists(path.join(root, "a.gz"))).toBe(false);

    await fs.writeFile(path.join(root, "b"), "hello");
    await runSpec(
      gzipTool,
      { paths: ["b"] },
      sb,
    );
    const fileStdout: RunSpecResult<{ paths?: string[]; force?: boolean; keep?: boolean; stdout?: boolean; suffix?: string; }> = await runSpec(
      gunzipTool,
      { paths: ["b.gz"], stdout: true },
      sb,
    );
    expect(fileStdout.result.stdout.toString()).toBe("hello");
    await fs.rm(path.join(root, "b.gz"));

    const compressed: RunSpecResult<{ paths?: string[]; force?: boolean; keep?: boolean; stdout?: boolean; level?: number; }> = await runSpec(
      gzipTool,
      { stdout: true },
      sb,
      { stdin: bufferStream("hello") },
    );
    expect(compressed.result.stdout.length).toBeGreaterThan(0);
    const decompressed: RunSpecResult<{ paths?: string[]; force?: boolean; keep?: boolean; stdout?: boolean; suffix?: string; }> = await runSpec(
      gunzipTool,
      { stdout: true },
      sb,
      { stdin: bufferStream(compressed.result.stdout) },
    );
    expect(decompressed.result.stdout.toString()).toBe("hello");
  });

  it("keeps inputs with keep and refuses existing output", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "hello");
    await runSpec(
      gzipTool,
      { paths: ["a"], keep: true },
      sb,
    );
    expect(await pathExists(path.join(root, "a"))).toBe(true);
    await expect(runSpec(
      gzipTool,
      { paths: ["a"] },
      sb,
    ),
    ).rejects.toMatchObject({ code: "exists" });
    await runSpec(
      gzipTool,
      {
        paths: ["a"],
        force: true,
        stdout: true,
      },
      sb,
    );
    await expect(runSpec(
      gunzipTool,
      { paths: ["a"] },
      sb,
    ),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("tar", () : void => {
  it("creates, lists and extracts tar archives", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "dir/a"), "a");
    await fs.writeFile(path.join(root, "dir/sub/b"), "b");
    await runSpec(
      tarTool,
      {
        mode: "create",
        archive: "a.tar",
        paths: ["dir"],
      },
      sb,
    );
    const list: RunSpecResult<{ directory?: string; paths?: string[]; verbose?: boolean; input?: string; member?: string; exclude?: string[]; gzip?: boolean; stripComponents?: number; mode: "list" | "create" | "extract"; archive: string; }> = await runSpec(
      tarTool,
      { mode: "list", archive: "a.tar" },
      sb,
    );
    expect(list.result.stdout.toString()).toContain("dir/sub/b");
    await fs.mkdir(path.join(root, "out"));
    await runSpec(
      tarTool,
      {
        mode: "extract",
        archive: "a.tar",
        directory: "out",
      },
      sb,
    );
    expect(await fs.readFile(path.join(root, "out/dir/sub/b"), "utf8")).toBe("b");
  });

  it("creates and extracts gzipped archives with strip-components", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await runSpec(
      tarTool,
      {
        mode: "create",
        archive: "a.tgz",
        paths: ["a"],
        gzip: true,
      },
      sb,
    );
    const list: RunSpecResult<{ directory?: string; paths?: string[]; verbose?: boolean; input?: string; member?: string; exclude?: string[]; gzip?: boolean; stripComponents?: number; mode: "list" | "create" | "extract"; archive: string; }> = await runSpec(
      tarTool,
      { mode: "list", archive: "a.tgz" },
      sb,
    );
    expect(list.result.stdout.toString()).toContain("a");
    await fs.mkdir(path.join(root, "out"));
    await runSpec(
      tarTool,
      {
        mode: "extract",
        archive: "a.tgz",
        directory: "out",
      },
      sb,
    );
    expect(await fs.readFile(path.join(root, "out/a"), "utf8")).toBe("a");
    await expect(runSpec(
      tarTool,
      { mode: "create", archive: "x.tar" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "invalid",
    });
  });
});

describe("zip and unzip", () : void => {
  it("creates, lists and extracts zip archives", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "dir/a"), "a");
    await fs.writeFile(path.join(root, "dir/sub/b"), "b");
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
    expect(list.result.stdout.toString()).toContain("dir/sub/b");
    await fs.mkdir(path.join(root, "out"));
    await runSpec(
      unzipTool,
      { archive: "a.zip", directory: "out" },
      sb,
    );
    expect(await fs.readFile(path.join(root, "out/dir/sub/b"), "utf8")).toBe("b");
  });

  it("honors overwrite flags", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await runSpec(
      zipTool,
      { archive: "a.zip", paths: ["a"] },
      sb,
    );
    await fs.mkdir(path.join(root, "out"));
    await fs.writeFile(path.join(root, "out/a"), "old");
    await expect(runSpec(
      unzipTool,
      { archive: "a.zip", directory: "out" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "exists",
    });
    await runSpec(
      unzipTool,
      {
        archive: "a.zip",
        directory: "out",
        overwrite: true,
      },
      sb,
    );
    expect(await fs.readFile(path.join(root, "out/a"), "utf8")).toBe("a");
    await runSpec(
      unzipTool,
      {
        archive: "a.zip",
        directory: "out",
        noOverwrite: true,
      },
      sb,
    );
  });

  it("skips an entry with an empty member name", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.writeFile(path.join(root, "empty.zip"), emptyNameZip());
    const result: RunSpecResult<unknown> = await runSpec(
      unzipTool,
      {
        archive: "empty.zip",
        directory: "out",
      },
      sb,
    );
    expect(result.result.metadata?.members).toEqual([]);
    expect(await pathExists(path.join(root, "out"))).toBe(true);
  });

  it("rejects a zip with a corrupt central directory", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await runSpec(
      zipTool,
      { archive: "good.zip", paths: ["a"] },
      sb,
    );
    const good: Buffer = await fs.readFile(path.join(root, "good.zip"));
    const directoryOffset: number = good.readUInt32LE(endOfCentralDirectory(good) + 16);
    await fs.writeFile(
      path.join(root, "corrupt.zip"),
      patched(
        good,
        directoryOffset,
        0,
      ),
    );
    await expect(runSpec(
      unzipTool,
      {
        archive: "corrupt.zip",
        mode: "list",
      },
      sb,
    )).rejects.toMatchObject({ code: "io" });
  });

  it("rejects an encrypted zip entry", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await runSpec(
      zipTool,
      { archive: "plain.zip", paths: ["a"] },
      sb,
    );
    const plain: Buffer = await fs.readFile(path.join(root, "plain.zip"));
    const directoryFlags: number = plain.readUInt32LE(endOfCentralDirectory(plain) + 16) + 8;
    const encrypted: Buffer = patched(
      patched(
        plain,
        6,
        0x01,
      ),
      directoryFlags,
      0x01,
    );
    await fs.writeFile(path.join(root, "encrypted.zip"), encrypted);
    await expect(runSpec(
      unzipTool,
      {
        archive: "encrypted.zip",
        directory: "out",
      },
      sb,
    )).rejects.toMatchObject({ code: "io" });
  });
});

describe("diff", () : void => {
  it("compares files and directories", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "one\n");
    await fs.writeFile(path.join(root, "b"), "two\n");
    const diff: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      { left: "a", right: "b" },
      sb,
    );
    expect(diff.result.exitCode).toBe(1);
    expect(diff.result.stdout.toString()).toContain("-one");
    expect(diff.result.stdout.toString()).toContain("+two");
    const brief: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "a",
        right: "b",
        brief: true,
      },
      sb,
    );
    expect(brief.result.stdout.toString()).toContain("differ");
    await fs.writeFile(path.join(root, "same"), "one\n");
    const same: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      { left: "a", right: "same" },
      sb,
    );
    expect(same.result.exitCode).toBe(0);
    await fs.mkdir(path.join(root, "left"));
    await fs.mkdir(path.join(root, "right"));
    await fs.writeFile(path.join(root, "left/x"), "x");
    await fs.writeFile(path.join(root, "left/same"), "same\n");
    await fs.writeFile(path.join(root, "right/same"), "same\n");
    const dirs: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
      diffTool,
      {
        left: "left",
        right: "right",
        recursive: true,
      },
      sb,
    );
    expect(dirs.result.stdout.toString()).toContain("Only in");
    await expect(runSpec(
      diffTool,
      {
        left: "left",
        right: "a",
        recursive: true,
      },
      sb,
    ),
    ).resolves.toBeTruthy();
  });
});

describe("mktemp and trash", () : void => {
  it("creates unique files and directories", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const file: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      { tmpdir: root, template: "x.XXX" },
      sb,
    );
    const filePath: string = file.result.stdout.toString().trim();
    expect(await pathExists(filePath)).toBe(true);
    const dir: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
      mktempTool,
      {
        tmpdir: root,
        template: "d.XXX",
        directory: true,
        suffix: ".suf",
      },
      sb,
    );
    const dirPath: string = dir.result.stdout.toString().trim();
    expect(dirPath.endsWith(".suf")).toBe(true);
    expect(await pathExists(dirPath)).toBe(true);
    await expect(runSpec(
      mktempTool,
      { tmpdir: root, template: "no-x" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("moves paths to the XDG trash", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    runtimeEnv().XDG_DATA_HOME = path.join(root, "data");
    await fs.writeFile(path.join(root, "a"), "a");
    await fs.writeFile(path.join(root, "b"), "b");
    const result: RunSpecResult<{ force?: boolean; paths: string[]; }> = await runSpec(
      trashTool,
      { paths: ["a", "b"] },
      sb,
    );
    expect(result.result.metadata).toMatchObject({ trashed: ["a", "b"] });
    expect(await pathExists(path.join(root, "a"))).toBe(false);
    const trashFiles: string[] = await fs.readdir(path.join(root, "data/Trash/files"));
    expect(trashFiles.sort()).toEqual(["a", "b"]);
    const info: string[] = await fs.readdir(path.join(root, "data/Trash/info"));
    expect(info).toHaveLength(2);
  });

  it("falls back to the home data directory", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    const previousHome: string | undefined = runtimeEnv().HOME;
    delete runtimeEnv().XDG_DATA_HOME;
    runtimeEnv().HOME = root;
    try {
      await fs.writeFile(path.join(root, "home.txt"), "x");
      const result: RunSpecResult<unknown> = await runSpec(
        trashTool,
        { paths: ["home.txt"] },
        sb,
      );
      expect(result.result.metadata).toMatchObject({ trashed: ["home.txt"] });
      expect(await pathExists(path.join(root, ".local/share/Trash/files/home.txt"))).toBe(true);
      expect(await fs.readdir(path.join(root, ".local/share/Trash/info"))).toHaveLength(1);
    } finally {
      if (previousHome === undefined) delete runtimeEnv().HOME;
      else runtimeEnv().HOME = previousHome;
    }
  });

  it("falls back to the runtime home directory when HOME is unset", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox } = await setup();
    delete runtimeEnv().XDG_DATA_HOME;
    delete runtimeEnv().HOME;
    await fs.writeFile(path.join(root, "home.txt"), "x");
    const result: RunSpecResult<unknown> = await withRuntime(
      { ...getRuntime(), homedir: (): string => root },
      async () : Promise<RunSpecResult<unknown>> => runSpec(
        trashTool,
        { paths: ["home.txt"] },
        sb,
      ),
    );
    expect(result.result.metadata).toMatchObject({ trashed: ["home.txt"] });
    expect(await pathExists(path.join(root, ".local/share/Trash/files/home.txt"))).toBe(true);
  });
});

/**
 * Copies a buffer and replaces one byte.
 *
 * @param buffer -
 * @param offset -
 * @param value -
 * @returns
 */
function patched(buffer: Buffer, offset: number, value: number): Buffer {
  const copy: Buffer = Buffer.from(buffer);
  copy[offset] = value;
  return copy;
}

/**
 * Finds the end-of-central-directory record offset.
 *
 * @param buffer -
 * @returns
 */
function endOfCentralDirectory(buffer: Buffer): number {
  return buffer.lastIndexOf(Buffer.from([
    0x50,
    0x4b,
    0x05,
    0x06,
  ]));
}

/**
 * Builds a minimal stored ZIP whose only member has an empty name.
 *
 * @returns
 */
function emptyNameZip(): Buffer {
  const local: Buffer = Buffer.alloc(30, 0);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  const central: Buffer = Buffer.alloc(46, 0);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  const end: Buffer = Buffer.alloc(22, 0);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46, 12);
  end.writeUInt32LE(30, 16);
  return Buffer.concat([
    local,
    central,
    end,
  ]);
}
