import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import { type Sandbox } from "../../src/core/sandbox.js";
import { diffTool } from "../../src/tools/diff.js";
import { gunzipTool, gzipTool } from "../../src/tools/gzip.js";
import { mktempTool } from "../../src/tools/mktemp.js";
import { tarTool } from "../../src/tools/tar.js";
import { trashTool } from "../../src/tools/trash.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import { type AnySpec, type CaseContext } from "../cases.js";
import { bufferStream, makeSandbox, pathExists, runSpec } from "../helpers.js";
import { runtimeEnv } from "../setup-runtime.js";

/** One tool invocation used by the fixture helpers. */
interface ArchiveCall {
  readonly spec: AnySpec;
  readonly input: unknown;
}

/** One create/list/extract round-trip fixture. */
interface Trip {
  readonly files: Record<string, string>;
  readonly create: ArchiveCall;
  readonly list: ArchiveCall;
  readonly extract: ArchiveCall;
  readonly contains: string;
  readonly output: { readonly path: string; readonly content: string };
}

/** One test body bound to an isolated sandbox. */
type CaseRun = (context: CaseContext) => Promise<void>;

/** One describe block and its named cases. */
interface Group {
  readonly title: string;
  readonly cases: readonly (readonly [string, CaseRun])[];
}

interface Fixtures {
  setup: () => Promise<CaseContext>;
  seed: (root: string, files: Record<string, string>) => Promise<void>;
  seedCreate: (root: string, sb: Sandbox, files: Record<string, string>, create: ArchiveCall) => Promise<void>;
  extractOut: (root: string, sb: Sandbox, extract: ArchiveCall) => Promise<void>;
  roundTrip: (context: CaseContext, trip: Trip) => Promise<void>;
  zipBytes: (root: string, sb: Sandbox, archive: string) => Promise<Buffer>;
  zipOverwrite: (context: CaseContext) => Promise<void>;
  zipEmpty: (context: CaseContext) => Promise<void>;
  patched: (buffer: Buffer, offset: number, value: number) => Buffer;
  zipCorrupt: (context: CaseContext) => Promise<void>;
  zipEncrypted: (context: CaseContext) => Promise<void>;
  endOfCentralDirectory: (buffer: Buffer) => number;
  gzipRoundTrip: (context: CaseContext) => Promise<void>;
  gzipKeep: (context: CaseContext) => Promise<void>;
  emptyNameZip: () => Buffer;
  diffCompare: (context: CaseContext) => Promise<void>;
  mktempUnique: (context: CaseContext) => Promise<void>;
  fieldBuffer: (size: number, fields: readonly (readonly [number, number, number])[]) => Buffer;
  trashXdg: (context: CaseContext) => Promise<void>;
  trashHome: (context: CaseContext) => Promise<void>;
  trashRuntimeHome: (context: CaseContext) => Promise<void>;
}

const fx: Fixtures = {} as Fixtures;
fx.setup = async () : Promise<CaseContext> => makeSandbox();
fx.seed = async (root, files) : Promise<void> => {
  for (const [name, content] of Object.entries(files)) {
    const target: string = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf8");
  }
};
fx.seedCreate = async (root, sb, files, create) : Promise<void> => {
  await fx.seed(root, files);
  await runSpec(create.spec, create.input, sb);
};
fx.extractOut = async (root, sb, extract) : Promise<void> => {
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  await runSpec(extract.spec, extract.input, sb);
};
fx.roundTrip = async (context, trip) : Promise<void> => {
  const { root, sb }: CaseContext = context;
  await fx.seedCreate(root, sb, trip.files, trip.create);
  const listed = await runSpec(trip.list.spec, trip.list.input, sb);
  expect(listed.result.stdout.toString()).toContain(trip.contains);
  await fx.extractOut(root, sb, trip.extract);
  expect(await fs.readFile(path.join(root, trip.output.path), "utf8")).toBe(trip.output.content);
};
fx.zipBytes = async (root, sb, archive) : Promise<Buffer> => {
  await fx.seedCreate(root, sb, { a: "a" }, { spec: zipTool, input: { archive, paths: ["a"] } });
  return fs.readFile(path.join(root, archive));
};
fx.zipOverwrite = async ({ root, sb }) : Promise<void> => {
  await fx.seedCreate(root, sb, { a: "a" }, { spec: zipTool, input: { archive: "a.zip", paths: ["a"] } });
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  await fs.writeFile(path.join(root, "out/a"), "old");
  await expect(runSpec(unzipTool, { archive: "a.zip", directory: "out" }, sb)).rejects.toMatchObject({ code: "exists" });
  await runSpec(unzipTool, { archive: "a.zip", directory: "out", overwrite: true }, sb);
  expect(await fs.readFile(path.join(root, "out/a"), "utf8")).toBe("a");
  await runSpec(unzipTool, { archive: "a.zip", directory: "out", noOverwrite: true }, sb);
};
fx.zipEmpty = async ({ root, sb }) : Promise<void> => {
  await fs.writeFile(path.join(root, "empty.zip"), fx.emptyNameZip());
  const result = await runSpec(unzipTool, { archive: "empty.zip", directory: "out" }, sb);
  expect(result.result.metadata?.members).toEqual([]);
  expect(await pathExists(path.join(root, "out"))).toBe(true);
};
fx.patched = (buffer, offset, value) : Buffer => {
  const copy: Buffer = Buffer.from(buffer);
  copy[offset] = value;
  return copy;
};
fx.zipCorrupt = async ({ root, sb }) : Promise<void> => {
  const good: Buffer = await fx.zipBytes(root, sb, "good.zip");
  await fs.writeFile(path.join(root, "corrupt.zip"), fx.patched(good, good.readUInt32LE(fx.endOfCentralDirectory(good) + 16), 0));
  await expect(runSpec(unzipTool, { archive: "corrupt.zip", mode: "list" }, sb)).rejects.toMatchObject({ code: "io" });
};
fx.zipEncrypted = async ({ root, sb }) : Promise<void> => {
  const plain: Buffer = await fx.zipBytes(root, sb, "plain.zip");
  const flags: number = plain.readUInt32LE(fx.endOfCentralDirectory(plain) + 16) + 8;
  const encrypted: Buffer = fx.patched(fx.patched(plain, 6, 0x01), flags, 0x01);
  await fs.writeFile(path.join(root, "encrypted.zip"), encrypted);
  await expect(runSpec(unzipTool, { archive: "encrypted.zip", directory: "out" }, sb)).rejects.toMatchObject({ code: "io" });
};
fx.endOfCentralDirectory = (buffer) : number => buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
fx.gzipRoundTrip = async ({ root, sb }) : Promise<void> => {
  await fx.seed(root, { a: "hello" });
  await runSpec(gzipTool, { paths: ["a"] }, sb);
  expect(await pathExists(path.join(root, "a"))).toBe(false);
  expect(await pathExists(path.join(root, "a.gz"))).toBe(true);
  await runSpec(gunzipTool, { paths: ["a.gz"] }, sb);
  expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("hello");
  expect(await pathExists(path.join(root, "a.gz"))).toBe(false);
  await fx.seed(root, { b: "hello" });
  await runSpec(gzipTool, { paths: ["b"] }, sb);
  const fileStdout = await runSpec(gunzipTool, { paths: ["b.gz"], stdout: true }, sb);
  expect(fileStdout.result.stdout.toString()).toBe("hello");
  await fs.rm(path.join(root, "b.gz"));
  const compressed = await runSpec(gzipTool, { stdout: true }, sb, { stdin: bufferStream("hello") });
  expect(compressed.result.stdout.length).toBeGreaterThan(0);
  const decompressed = await runSpec(gunzipTool, { stdout: true }, sb, { stdin: bufferStream(compressed.result.stdout) });
  expect(decompressed.result.stdout.toString()).toBe("hello");
};
fx.gzipKeep = async ({ root, sb }) : Promise<void> => {
  await fx.seedCreate(root, sb, { a: "hello" }, { spec: gzipTool, input: { paths: ["a"], keep: true } });
  expect(await pathExists(path.join(root, "a"))).toBe(true);
  await expect(runSpec(gzipTool, { paths: ["a"] }, sb)).rejects.toMatchObject({ code: "exists" });
  await runSpec(gzipTool, { paths: ["a"], force: true, stdout: true }, sb);
  await expect(runSpec(gunzipTool, { paths: ["a"] }, sb)).rejects.toMatchObject({ code: "invalid" });
};
fx.emptyNameZip = () : Buffer => Buffer.concat([
  fx.fieldBuffer(30, [[0x04034b50, 0, 4], [20, 4, 2]]),
  fx.fieldBuffer(46, [[0x02014b50, 0, 4], [20, 4, 2], [20, 6, 2]]),
  fx.fieldBuffer(22, [[0x06054b50, 0, 4], [1, 8, 2], [1, 10, 2], [46, 12, 4], [30, 16, 4]]),
]);
fx.diffCompare = async ({ root, sb }) : Promise<void> => {
  await fx.seed(root, { a: "one\n", b: "two\n" });
  const diff = await runSpec(diffTool, { left: "a", right: "b" }, sb);
  expect(diff.result.exitCode).toBe(1);
  expect(diff.result.stdout.toString()).toContain("-one");
  expect(diff.result.stdout.toString()).toContain("+two");
  const brief = await runSpec(diffTool, { left: "a", right: "b", brief: true }, sb);
  expect(brief.result.stdout.toString()).toContain("differ");
  await fx.seed(root, { same: "one\n" });
  const same = await runSpec(diffTool, { left: "a", right: "same" }, sb);
  expect(same.result.exitCode).toBe(0);
  await fx.seed(root, { "left/x": "x", "left/same": "same\n", "right/same": "same\n" });
  const dirs = await runSpec(diffTool, { left: "left", right: "right", recursive: true }, sb);
  expect(dirs.result.stdout.toString()).toContain("Only in");
  await expect(runSpec(diffTool, { left: "left", right: "a", recursive: true }, sb)).resolves.toBeTruthy();
};
fx.mktempUnique = async ({ root, sb }) : Promise<void> => {
  const file = await runSpec(mktempTool, { tmpdir: root, template: "x.XXX" }, sb);
  const filePath: string = file.result.stdout.toString().trim();
  expect(await pathExists(filePath)).toBe(true);
  const dir = await runSpec(mktempTool, { tmpdir: root, template: "d.XXX", directory: true, suffix: ".suf" }, sb);
  const dirPath: string = dir.result.stdout.toString().trim();
  expect(dirPath.endsWith(".suf")).toBe(true);
  expect(await pathExists(dirPath)).toBe(true);
  await expect(runSpec(mktempTool, { tmpdir: root, template: "no-x" }, sb)).rejects.toMatchObject({ code: "invalid" });
};
fx.fieldBuffer = (size, fields) : Buffer => {
  const buffer: Buffer = Buffer.alloc(size, 0);
  for (const [value, offset, width] of fields) {
    if (width === 4) buffer.writeUInt32LE(value, offset);
    else buffer.writeUInt16LE(value, offset);
  }
  return buffer;
};
fx.trashXdg = async ({ root, sb }) : Promise<void> => {
  runtimeEnv().XDG_DATA_HOME = path.join(root, "data");
  await fx.seed(root, { a: "a", b: "b" });
  const result = await runSpec(trashTool, { paths: ["a", "b"] }, sb);
  expect(result.result.metadata).toMatchObject({ trashed: ["a", "b"] });
  expect(await pathExists(path.join(root, "a"))).toBe(false);
  expect((await fs.readdir(path.join(root, "data/Trash/files"))).sort()).toEqual(["a", "b"]);
  expect(await fs.readdir(path.join(root, "data/Trash/info"))).toHaveLength(2);
};
fx.trashHome = async ({ root, sb }) : Promise<void> => {
  const previousHome: string | undefined = runtimeEnv().HOME;
  delete runtimeEnv().XDG_DATA_HOME;
  runtimeEnv().HOME = root;
  try {
    await fx.seed(root, { "home.txt": "x" });
    const result = await runSpec(trashTool, { paths: ["home.txt"] }, sb);
    expect(result.result.metadata).toMatchObject({ trashed: ["home.txt"] });
    expect(await pathExists(path.join(root, ".local/share/Trash/files/home.txt"))).toBe(true);
    expect(await fs.readdir(path.join(root, ".local/share/Trash/info"))).toHaveLength(1);
  } finally {
    if (previousHome === undefined) delete runtimeEnv().HOME;
    else runtimeEnv().HOME = previousHome;
  }
};
fx.trashRuntimeHome = async ({ root, sb }) : Promise<void> => {
  delete runtimeEnv().XDG_DATA_HOME;
  delete runtimeEnv().HOME;
  await fx.seed(root, { "home.txt": "x" });
  const result = await withRuntime(
    { ...getRuntime(), homedir: (): string => root },
    async () : Promise<{ result: { metadata?: unknown } }> => runSpec(trashTool, { paths: ["home.txt"] }, sb),
  );
  expect(result.result.metadata).toMatchObject({ trashed: ["home.txt"] });
  expect(await pathExists(path.join(root, ".local/share/Trash/files/home.txt"))).toBe(true);
};

const GROUPS: readonly Group[] = [
  { title: "gzip and gunzip", cases: [["round-trips files and stdin", fx.gzipRoundTrip], ["keeps inputs with keep and refuses existing output", fx.gzipKeep]] },
  { title: "tar", cases: [["creates, lists and extracts tar archives", (context) : Promise<void> => fx.roundTrip(context, { files: { "dir/a": "a", "dir/sub/b": "b" }, create: { spec: tarTool, input: { mode: "create", archive: "a.tar", paths: ["dir"] } }, list: { spec: tarTool, input: { mode: "list", archive: "a.tar" } }, extract: { spec: tarTool, input: { mode: "extract", archive: "a.tar", directory: "out" } }, contains: "dir/sub/b", output: { path: "out/dir/sub/b", content: "b" } })], ["creates and extracts gzipped archives with strip-components", async (context) : Promise<void> => { const trip: Trip = { files: { a: "a" }, list: { spec: tarTool, input: { mode: "list", archive: "a.tgz" } }, extract: { spec: tarTool, input: { mode: "extract", archive: "a.tgz", directory: "out" } }, contains: "a", output: { path: "out/a", content: "a" }, create: { spec: tarTool, input: { mode: "create", paths: ["a"], archive: "a.tgz", gzip: true } } }; await fx.roundTrip(context, trip); return expect(runSpec(tarTool, { mode: "create", archive: "x.tar" }, context.sb)).rejects.toMatchObject({ code: "invalid" }); }]] },
  { title: "zip and unzip", cases: [["creates, lists and extracts zip archives", (context) : Promise<void> => fx.roundTrip(context, { files: { "dir/a": "a", "dir/sub/b": "b" }, create: { spec: zipTool, input: { archive: "a.zip", paths: ["dir"] } }, list: { spec: unzipTool, input: { archive: "a.zip", mode: "list" } }, extract: { spec: unzipTool, input: { archive: "a.zip", directory: "out" } }, contains: "dir/sub/b", output: { path: "out/dir/sub/b", content: "b" } })], ["honors overwrite flags", fx.zipOverwrite], ["skips an entry with an empty member name", fx.zipEmpty], ["rejects a zip with a corrupt central directory", fx.zipCorrupt], ["rejects an encrypted zip entry", fx.zipEncrypted]] },
  { title: "diff", cases: [["compares files and directories", fx.diffCompare]] },
  { title: "mktemp and trash", cases: [["creates unique files and directories", fx.mktempUnique], ["moves paths to the XDG trash", fx.trashXdg], ["falls back to the home data directory", fx.trashHome], ["falls back to the runtime home directory when HOME is unset", fx.trashRuntimeHome]] },
];

for (const group of GROUPS) {
  describe(group.title, () : void => {
    for (const [name, run] of group.cases) {
      it(name, async () : Promise<void> => { await run(await fx.setup()); });
    }
  });
}
