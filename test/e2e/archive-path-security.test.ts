import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import * as tar from "tar-stream";
import { ZipFile as ZipWriter } from "yazl";
import type { FileHandle } from "node:fs/promises";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import {
  chmodDirectoryNoFollow,
  safeDirectoryMode,
  safeMode,
  writeFully,
  writeOutput,
} from "../../src/core/safe-output.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { collect } from "../../src/core/stream.js";
import { arTool } from "../../src/tools/ar.js";
import { cpioTool, hexField } from "../../src/tools/cpio.js";
import { ddTool } from "../../src/tools/dd.js";
import { diffTool } from "../../src/tools/diff.js";
import { grepTool } from "../../src/tools/grep.js";
import { gunzipTool, gzipTool } from "../../src/tools/gzip.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { splitTool } from "../../src/tools/split.js";
import { tarTool } from "../../src/tools/tar.js";
import { teeTool } from "../../src/tools/tee.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import type { AnySpec } from "../cases.js";
import { runGated, type GatedRun } from "../gated.js";
import { makeRoot, pathExists } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

interface Fixture {
  root: string;
  outside: string;
  outsideFile: string;
  sb: Sandbox;
}

type FormatLabel = "tar" | "zip" | "cpio" | "ar";

interface Member {
  name: string;
  mode: number;
  data?: Buffer;
  target?: string;
  directory?: boolean;
}

interface Format {
  extension: string;
  createSpec: AnySpec;
  extractSpec: AnySpec;
  explicitMode: boolean;
}

interface ArchiveCase {
  label: FormatLabel;
  createSpec: AnySpec;
  create: Record<string, unknown>;
  extractSpec: AnySpec;
  extract: Record<string, unknown>;
}

type Body = (fixture: Fixture) => Promise<void>;

type Test = readonly [string, string, Body, number?];

const FORMATS: Record<FormatLabel, Format> = {
  tar: { extension: "tar", createSpec: tarTool, extractSpec: tarTool, explicitMode: true },
  zip: { extension: "zip", createSpec: zipTool, extractSpec: unzipTool, explicitMode: false },
  cpio: { extension: "cpio", createSpec: cpioTool, extractSpec: cpioTool, explicitMode: true },
  ar: { extension: "a", createSpec: arTool, extractSpec: arTool, explicitMode: true },
};

const ALL_LABELS: readonly FormatLabel[] = ["tar", "zip", "cpio", "ar"];

const DIRECTORY_LABELS: readonly FormatLabel[] = ["tar", "zip", "cpio"];

// GNU cpio 2.15 `cpio -o --format=newc` output for hello.txt ("hi\n").
const GNU_HEX_CPIO: Buffer = Buffer.from(
  "303730373031303031333946324130303030383141343030303030334538303030303033453830303030303030313030303030303030303030303030303330303030303030303030303030303341303030303030303030303030303030303030303030303041303030303030303068656c6c6f2e7478740068690a003037303730313030303030303030303030303030303030303030303030303030303030303030303030303030303130303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030423030303030303030545241494c455221212100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
  "hex",
).subarray(0, 512);

const LEGACY_OCTAL_CPIO: Buffer = Buffer.from(
  "30373037303130303030303030313030313030363434303030303030303030303030303030303030303030303031303030303030303030303030303030343030303030303030303030303030303030303030303030303030303030303030303030303030313330303030303030306c65676163792e74787400006f6c640a3037303730313030303030303030303030303030303030303030303030303030303030303030303030303030303130303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303031333030303030303030545241494c45522121210000",
  "hex",
);

const LEGACY_EMPTY_CPIO: Buffer = Buffer.from(
  "3037303730313030303030303030303030303030303030303030303030303030303030303030303030303030303130303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303031333030303030303030545241494c45522121210000",
  "hex",
);

// One sandbox with an external directory, plus the archive and assertion frames
// the suites below share. Methods call each other through `this`.
const H = {
  async fixture(): Promise<Fixture> {
    const [root, outside]: [string, string] = await Promise.all([makeRoot("fs-sec-archive-"), makeRoot("fs-sec-archive-out-")]);
    runtimeRoots().push(root, outside);
    const outsideFile: string = path.join(outside, "target.txt");
    await fs.writeFile(outsideFile, "outside-original");
    return { root, outside, outsideFile, sb: await Sandbox.create(root) };
  },

  denied(run: GatedRun): void {
    expect(run.error).toBeInstanceOf(Error);
    expect((run.error as Error).message).toBe("permission denied by test");
    expect(run.requests).toContainEqual(expect.objectContaining({ action: "external_directory" }));
  },

  requested(run: GatedRun, action: string): string[] {
    return run.requests
      .filter((request: PermissionAssertInput) : boolean => request.action === action)
      .flatMap((request: PermissionAssertInput) : string[] => [...request.resources]);
  },

  external(run: GatedRun, outside: string): void {
    this.denied(run);
    expect(this.requested(run, "external_directory")).toContain(`${outside}/*`);
  },

  noRequest(run: GatedRun, resource: string): void {
    expect(run.requests.every((request: PermissionAssertInput) : boolean => !request.resources.includes(resource))).toBe(true);
  },

  async file(target: string, content: string): Promise<void> {
    expect(await fs.readFile(target, "utf8")).toBe(content);
  },

  async mode(target: string, mode: number, mask: number = 0o7777): Promise<void> {
    expect((await fs.stat(target)).mode & mask).toBe(mode);
  },

  async modes(root: string, directory: string, entries: readonly (readonly [string, number])[]): Promise<void> {
    for (const [name, value] of entries) await this.mode(path.join(root, directory, name), value);
  },

  async link(target: string, value: boolean = true): Promise<void> {
    expect((await fs.lstat(target)).isSymbolicLink()).toBe(value);
  },

  async missing(target: string): Promise<void> {
    expect(await pathExists(target)).toBe(false);
  },

  async dirLink(link: string, target: string): Promise<void> {
    await fs.symlink(target, link, "dir");
  },

  // Creates `out` and points `out/<name>` at an external directory.
  async trap(root: string, target: string, name: string): Promise<void> {
    await fs.mkdir(path.join(root, "out"));
    await this.dirLink(path.join(root, "out", name), target);
  },

  ok(run: GatedRun): GatedRun {
    expect(run.error).toBeUndefined();
    return run;
  },

  err(run: GatedRun, code: string): GatedRun {
    expect(run.error).toMatchObject({ code });
    return run;
  },

  async run(spec: AnySpec, input: unknown, sb: Sandbox, code?: string): Promise<GatedRun> {
    const result: GatedRun = await runGated(spec, input, sb);
    return code === undefined ? this.ok(result) : this.err(result, code);
  },

  async deniedRun(spec: AnySpec, input: unknown, sb: Sandbox): Promise<GatedRun> {
    return runGated(spec, input, sb, (request: PermissionAssertInput): boolean => request.action === "external_directory");
  },

  async untouched(
    spec: AnySpec,
    input: unknown,
    fixture: Fixture,
  ): Promise<GatedRun> {
    const denied: GatedRun = await this.deniedRun(spec, input, fixture.sb);
    this.external(denied, fixture.outside);
    await this.file(fixture.outsideFile, "outside-original");
    return denied;
  },

  async allUntouched(pairs: readonly (readonly [AnySpec, Record<string, unknown>])[], fixture: Fixture): Promise<void> {
    for (const [spec, input] of pairs) {
      await this.untouched(spec, input, fixture);
    }
  },

  async interrupted(spec: AnySpec, input: unknown, sb: Sandbox, signal: AbortSignal): Promise<void> {
    expect((await runGated(spec, input, sb, undefined, { signal })).error).toMatchObject({ code: "interrupted" });
  },

  withMode(format: Format, mode: "create" | "extract", input: Record<string, unknown>): Record<string, unknown> {
    return format.explicitMode ? { mode, ...input } : input;
  },

  archiveOf(label: FormatLabel, base: string): string {
    return `${base}.${FORMATS[label].extension}`;
  },

  extractOf(label: FormatLabel, archive: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
    return this.withMode(FORMATS[label], "extract", { archive, directory: "out", ...extra });
  },

  row(label: FormatLabel, base: string, create: Record<string, unknown>, extract: Record<string, unknown> = {}): ArchiveCase {
    const archive: string = this.archiveOf(label, base);
    const { createSpec, extractSpec }: Format = FORMATS[label];
    return { label, createSpec, create: this.withMode(FORMATS[label], "create", { archive, ...create }), extractSpec, extract: this.extractOf(label, archive, extract) };
  },

  rows(labels: readonly FormatLabel[], base: string, create: Record<string, unknown>): ArchiveCase[] {
    return labels.map((label: FormatLabel) : ArchiveCase => this.row(label, base, create));
  },

  createThrough(label: FormatLabel, archive: string): Record<string, unknown> {
    const body: Record<string, unknown> = label === "ar" ? { paths: ["member.txt"] } : { input: "x", member: "member" };
    return this.withMode(FORMATS[label], "create", { archive, ...body });
  },

  action(label: FormatLabel): string {
    return label === "zip" ? "fs_unzip" : `fs_${label}`;
  },

  async createThenExtract(testCase: ArchiveCase, sb: Sandbox): Promise<void> {
    await this.run(testCase.createSpec, testCase.create, sb);
    await this.run(testCase.extractSpec, testCase.extract, sb);
  },

  async tarMembers(sb: Sandbox, archive: string, paths: readonly string[], directory: string | undefined): Promise<unknown> {
    const create: Record<string, unknown> = directory === undefined
      ? { mode: "create", archive, paths }
      : { mode: "create", archive, paths, directory };
    await this.run(tarTool, create, sb);
    return (await runGated(tarTool, { mode: "list", archive }, sb)).result?.metadata.members;
  },

  async cpioNames(sb: Sandbox, archive: string, paths: readonly string[]): Promise<string> {
    await this.run(cpioTool, { mode: "create", archive, paths }, sb);
    return (await runGated(cpioTool, { mode: "list", archive }, sb)).result?.stdout.toString() ?? "";
  },

  async externalArchive(root: string, outside: string, archive: string): Promise<void> {
    const external: string = path.join(outside, archive);
    await fs.copyFile(path.join(root, archive), external);
    await fs.symlink(external, path.join(root, `archive${path.extname(archive)}`));
  },

  // Denies a root extraction symlink, then the same archive through `out/dir`.
  async rootAndChild(testCase: ArchiveCase, fixture: Fixture): Promise<void> {
    const { root, outside, sb }: Fixture = fixture;
    await this.dirLink(path.join(root, "out"), outside);
    this.denied(await this.deniedRun(testCase.extractSpec, testCase.extract, sb));
    await this.missing(path.join(outside, "dir/file"));
    await fs.rm(path.join(root, "out"), { recursive: true, force: true });
    await fs.mkdir(path.join(root, "out"));
    await this.dirLink(path.join(root, "out/dir"), outside);
    this.external(await this.deniedRun(testCase.extractSpec, testCase.extract, sb), outside);
    await this.file(path.join(outside, "target.txt"), "outside-original");
    await this.missing(path.join(outside, "file"));
  },

  async writeArchive(root: string, archive: string, bytes: string | Buffer | Promise<Buffer>): Promise<void> {
    await fs.writeFile(path.join(root, archive), await bytes);
  },

  async symlinkArchive(root: string, archive: string, link: string, child: string, target: string): Promise<void> {
    const members: readonly Member[] = [{ name: link, mode: 0o120777, target }, { name: child, mode: 0o100644, data: Buffer.from("pwned") }];
    await fs.writeFile(path.join(root, archive), this.encodeCpio(members));
  },

  symlinkMembers(prefix: string): Member[] {
    const base: string = prefix === "" ? "" : `${prefix}/`;
    return [
      { name: `${base}link`, mode: 0o120777, target: "sub" },
      { name: `${base}link/file`, mode: 0o100644, data: Buffer.from("pwned") },
    ];
  },

  // Archive encoders: tar and zip through their libraries, newc cpio by hand.
  encodeTar(members: readonly Member[]): Promise<Buffer> {
    const pack: tar.Pack = tar.pack();
    for (const member of members) {
      const data: Buffer = member.data ?? Buffer.alloc(0);
      if (member.target === undefined) {
        const type: "directory" | "file" = member.directory === true ? "directory" : "file";
        pack.entry({ name: member.name, type, mode: member.mode, size: data.length }, data);
      } else {
        pack.entry({ name: member.name, type: "symlink", mode: member.mode, linkname: member.target });
      }
    }
    pack.finalize();
    return collect(pack as AsyncIterable<Buffer>);
  },

  async encodeZip(members: readonly Member[]): Promise<Buffer> {
    const writer: ZipWriter = new ZipWriter();
    for (const member of members) {
      if (member.directory === true) writer.addEmptyDirectory(member.name, { mode: member.mode });
      else writer.addBuffer(member.data ?? Buffer.from(member.target ?? ""), member.name, { mode: member.mode, compress: false });
    }
    writer.end();
    return collect(writer.outputStream as AsyncIterable<Buffer>);
  },

  encodeCpio(members: readonly Member[]): Buffer {
    const records: Buffer[] = members.map((member: Member) : Buffer => this.newcEntry(member.name, member.data ?? Buffer.from(member.target ?? ""), member.mode));
    return Buffer.concat([...records, this.newcTrailer()]);
  },

  async encode(label: FormatLabel, members: readonly Member[]): Promise<Buffer> {
    if (label === "tar") return this.encodeTar(members);
    return label === "zip" ? this.encodeZip(members) : this.encodeCpio(members);
  },

  pad4(value: number): Buffer {
    return Buffer.alloc((4 - (value % 4)) % 4);
  },

  newcRecord(name: string, fields: readonly number[], data: Buffer): Buffer {
    const nameBytes: Buffer = Buffer.from(`${name}\0`, "utf8");
    const header: Buffer = Buffer.from(`070701${fields.map((value: number) : string => value.toString(16).padStart(8, "0")).join("")}`, "ascii");
    return Buffer.concat([
      header,
      nameBytes,
      this.pad4(header.length + nameBytes.length),
      data,
      this.pad4(data.length),
    ]);
  },

  newcEntry(name: string, data: Buffer, mode: number = 0o100644): Buffer {
    return this.newcRecord(name, [1, mode, 0, 0, 1, 0, data.length, 0, 0, 0, 0, name.length + 1, 0], data);
  },

  newcTrailer(): Buffer {
    return this.newcRecord("TRAILER!!!", [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, "TRAILER!!!".length + 1, 0], Buffer.alloc(0));
  },

  ustarMember(name: string, mode: number): Buffer {
    const header: Buffer = Buffer.alloc(512, 0);
    header.write(name, 0, "ascii");
    header.write(`${mode.toString(8).padStart(7, "0")}\0`, 100, "ascii");
    const fixed: string = ["0000000", "0000000", "00000000001", "00000000000"].map((text: string) : string => `${text}\u0000`).join("");
    header.write(`${fixed}${" ".repeat(8)}0`, 108, "ascii");
    header.write("ustar\u0000", 257, "ascii");
    header.write("00", 263, "ascii");
    const sum: number = header.reduce((total: number, byte: number) : number => total + byte, 0);
    header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
    return Buffer.concat([header, Buffer.from("x"), Buffer.alloc(511, 0)]);
  },

  tarModeArchive(modes: readonly number[]): Buffer {
    const members: Buffer[] = modes.map((mode: number, index: number) : Buffer => this.ustarMember(`file${index}`, mode));
    return Buffer.concat([...members, Buffer.alloc(1024, 0)]);
  },

  arHeader(name: string, size: string, fields: { mode?: string } = {}): string {
    return [
      `${name}/`.padEnd(16, " "),
      "0".padStart(12, " "),
      "0".padStart(6, " "),
      "0".padStart(6, " "),
      (fields.mode ?? "100644").padStart(8, " "),
      size.padStart(10, " "),
      "`\n",
    ].join("");
  },

  arArchive(name: string, data: Buffer): Buffer {
    const chunks: Buffer[] = [
      Buffer.from("!<arch>\n", "ascii"),
      Buffer.from(this.arHeader(name, String(data.length)), "ascii"),
      data,
    ];
    if (data.length % 2 === 1) chunks.push(Buffer.from("\n", "ascii"));
    return Buffer.concat(chunks);
  },

  async *failing(fail: boolean): AsyncGenerator<Buffer> {
    if (fail) throw new Error("stream failed");
    yield Buffer.alloc(0);
  },

  async gzipText(text: string): Promise<Buffer> {
    return promisify(gzip)(Buffer.from(text, "utf8"));
  },

  patched(base: Buffer, offset: number, value: string): Buffer {
    const copy: Buffer = Buffer.from(base);
    copy.write(value, offset, "ascii");
    return copy;
  },

  async cpioRejected(root: string, sb: Sandbox, archive: string, bytes: Buffer): Promise<void> {
    await this.writeArchive(root, archive, bytes);
    this.err(await runGated(cpioTool, { mode: "list", archive }, sb), "archive");
  },
};

const PREFLIGHT_CASES: readonly ArchiveCase[] = H.rows(ALL_LABELS, "two", { paths: ["a", "b"] });
const MODE_CASES: readonly ArchiveCase[] = H.rows(ALL_LABELS, "mode", { paths: ["setuid"] });
const DIRECTORY_MODE_CASES: readonly ArchiveCase[] = H.rows(DIRECTORY_LABELS, "modes", { paths: ["src"] });

const FILE_LINK_CASES: readonly ArchiveCase[] = [
  ...H.rows(DIRECTORY_LABELS, "file", { input: "x", member: "file" }),
  H.row("ar", "file", { paths: ["source"] }),
];
const DIRECTORY_LINK_CASES: readonly ArchiveCase[] = H.rows(DIRECTORY_LABELS, "dir", { paths: ["dir"] });
const EXTRACTION_CASES: readonly ArchiveCase[] = H.rows(DIRECTORY_LABELS, "case", { input: "x", member: "dir/file" });

const TESTS: readonly Test[] = [
      ["final symlink output writes", "gates tee and writes the canonical target only when external is allowed", async (fixture: Fixture) => {
        const link: string = path.join(fixture.root, "tee-link");
        await fs.symlink(fixture.outsideFile, link);
        const denied: GatedRun = await H.untouched(teeTool, { paths: ["tee-link"], content: "pwned" }, fixture);
        expect(H.requested(denied, "external_directory")).toContain(`${fixture.outside}/*`);
        const allowed: GatedRun = await H.run(teeTool, { paths: ["tee-link"], content: "pwned" }, fixture.sb);
        await H.file(fixture.outsideFile, "pwned");
        await H.link(link);
        const granted: string[] = H.requested(allowed, "fs_tee");
        expect(granted).toContain(fixture.outsideFile);
      }],
      // One row per format, each listing the archive input it needs.
      ...ALL_LABELS.map((label: FormatLabel) : Test => ["final symlink output writes", `gates ${label} create through an external archive symlink`, async (fixture: Fixture) => {
          if (label === "ar") await fs.writeFile(path.join(fixture.root, "member.txt"), "x");
          await fs.symlink(fixture.outsideFile, path.join(fixture.root, "archive-link"));
          await H.untouched(FORMATS[label].createSpec, H.createThrough(label, "archive-link"), fixture);
        }]),
      ["final symlink output writes", "gates gzip and gunzip outputs through a symlink", async (fixture: Fixture) => {
        await fs.writeFile(path.join(fixture.root, "gzin"), "hello");
        await fs.writeFile(path.join(fixture.root, "packed.gz"), await H.gzipText("hello"));
        for (const name of ["gzin.gz", "packed"]) await fs.symlink(fixture.outsideFile, path.join(fixture.root, name));
        await H.allUntouched([[gzipTool, { paths: ["gzin"] }], [gunzipTool, { paths: ["packed.gz"] }]], fixture);
      }],
      ["final symlink output writes", "gates split, dd and pipe output through a symlink", async (fixture: Fixture) => {
        await fs.writeFile(path.join(fixture.root, "data"), "hello");
        for (const name of ["xaa", "dd-out", "pipe-out"]) await fs.symlink(fixture.outsideFile, path.join(fixture.root, name));
        await H.untouched(splitTool, { input: "data", prefix: "x", bytes: 10 }, fixture);
        expect(await pathExists(path.join(fixture.root, "xaa"))).toBe(true);
        await H.allUntouched([[ddTool, { input: "data", output: "dd-out" }], [pipeTool, { stages: [{ tool: "rev" }], input: "hello\n", output: "pipe-out" }]], fixture);
      }],
      ["final symlink output writes", "writes an allowed pipe output with append and rejects a directory sink", async ({ root, sb }: Fixture) => {
        await H.writeArchive(root, "out.txt", "a");
        await H.run(pipeTool, { stages: [{ tool: "rev" }], input: "b\n", output: "out.txt", append: true }, sb);
        await H.file(path.join(root, "out.txt"), "ab\n");
        await H.run(teeTool, { paths: ["."], content: "x" }, sb, "not-file");
      }],
      ["final symlink output writes", "streams to an output and wraps a failing stream", async ({ root }: Fixture) => {
        const target: string = path.join(root, "streamed");
        await writeOutput(target, (async function* () : AsyncGenerator<Buffer> {
          yield Buffer.from("a");
          yield Buffer.from("b");
        })());
        await H.file(target, "ab");
        await expect(writeOutput(path.join(root, "failed"), H.failing(true))).rejects.toMatchObject({ code: "io" });
      }],
      ["follow-up hardening", "gates a cpio file source by its containing external directory", async (fixture: Fixture) => {
        await H.untouched(cpioTool, { mode: "create", archive: "source.cpio", paths: [fixture.outsideFile], directory: fixture.outside }, fixture);
        await H.missing(path.join(fixture.root, "source.cpio"));
      }],
      ["follow-up hardening", "preserves stable not-file codes for ar and dd directory outputs", async ({ root, sb }: Fixture) => {
        await H.writeArchive(root, "member.a", H.arArchive("file", Buffer.from("x")));
        await fs.mkdir(path.join(root, "archive-out/file"), { recursive: true });
        await H.run(arTool, { mode: "extract", archive: "member.a", directory: "archive-out" }, sb, "not-file");
        await fs.writeFile(path.join(root, "data"), "x");
        await fs.mkdir(path.join(root, "dd-out"));
        await H.run(ddTool, { input: "data", output: "dd-out" }, sb, "not-file");
      }],
      ["follow-up hardening", "retries partial writes and rejects zero progress", async () => {
        const target: Buffer = Buffer.alloc(6);
        const partial: FileHandle = {
          async write(data: Buffer, offset: number, length: number, position: number = 0) : Promise<{ bytesWritten: number; buffer: Buffer; }> {
            const bytesWritten: number = Math.min(2, length);
            data.copy(target, position, offset, offset + bytesWritten);
            return { bytesWritten, buffer: data };
          },
        } as unknown as FileHandle;
        await writeFully(partial, Buffer.from("abcdef"), 0);
        expect(target.toString("utf8")).toBe("abcdef");
        const stuck: FileHandle = {
          async write() : Promise<{ bytesWritten: number; buffer: Buffer; }> {
            return { bytesWritten: 0, buffer: Buffer.alloc(0) };
          },
        } as unknown as FileHandle;
        const failing: FileHandle = {
          async write() : Promise<never> {
            throw new Error("write failed");
          },
        } as unknown as FileHandle;
        for (const handle of [stuck, failing]) await expect(writeFully(handle, Buffer.from("x"), 0)).rejects.toMatchObject({ code: "io" });
      }],
      ["follow-up hardening", "surfaces an aborted signal as interrupted before writing", async ({ root, sb }: Fixture) => {
        const controller: AbortController = new AbortController();
        controller.abort();
        await H.interrupted(teeTool, { paths: ["aborted"], content: "x" }, sb, controller.signal);
        await H.missing(path.join(root, "aborted"));
        await fs.writeFile(path.join(root, "input"), "x");
        await H.interrupted(cpioTool, { mode: "create", archive: "aborted.cpio", paths: ["input"] }, sb, controller.signal);
        await H.missing(path.join(root, "aborted.cpio"));
      }],
      ["follow-up hardening", "honors tar create directory and nested source member names", async ({ root, sb }: Fixture) => {
        await fs.mkdir(path.join(root, "base/dir/sub"), { recursive: true });
        await fs.writeFile(path.join(root, "base/dir/sub/file"), "base");
        await fs.mkdir(path.join(root, "dir/sub"), { recursive: true });
        await fs.writeFile(path.join(root, "dir/sub/file"), "nested");
        const rows: readonly (readonly [string, readonly string[], string | undefined])[] = [
          ["base.tar", ["dir/sub"], "base"],
          ["nested.tar", ["dir/sub"], undefined],
          ["absolute.tar", [path.join(root, "base/dir/sub")], "base"],
          ["absolute-root.tar", [path.join(root, "dir/sub")], "base"],
        ];
        for (const [archive, paths, directory] of rows) {
          expect(await H.tarMembers(sb, archive, paths, directory)).toEqual(["dir/sub", "dir/sub/file"]);
        }
        await H.run(tarTool, { mode: "extract", archive: "base.tar", directory: "out" }, sb);
        await H.file(path.join(root, "out/dir/sub/file"), "base");
      }],
      ["follow-up hardening", "falls back to safe tar member names for traversing and external sources", async (fixture: Fixture) => {
        await fs.mkdir(path.join(fixture.root, "base"));
        await fs.mkdir(path.join(fixture.root, "outside"));
        await fs.writeFile(path.join(fixture.root, "outside/file"), "x");
        expect(await H.tarMembers(fixture.sb, "escape.tar", ["../outside/file"], "base")).toEqual(["file"]);
        expect(await H.tarMembers(fixture.sb, "external.tar", [fixture.outsideFile], undefined)).toEqual(["target.txt"]);
        const names: string[] = await H.tarMembers(fixture.sb, "self.tar", [fixture.root], ".") as string[];
        expect(names[0]).toBe(path.basename(fixture.root));
        expect(names).toContain(`${path.basename(fixture.root)}/outside/file`);
      }],
      ["follow-up hardening", "keeps tar exclusion and bounded traversal order", async ({ root, sb }: Fixture) => {
        await fs.mkdir(path.join(root, "dir/skip"), { recursive: true });
        await fs.writeFile(path.join(root, "dir/a.txt"), "a");
        await fs.writeFile(path.join(root, "dir/skip/b.txt"), "b");
        await fs.writeFile(path.join(root, "dir/z.txt"), "z");
        await H.run(tarTool, { mode: "create", archive: "tree.tar", paths: ["dir"], exclude: ["skip"] }, sb);
        const output: string = (await runGated(tarTool, { mode: "list", archive: "tree.tar" }, sb)).result?.stdout.toString() ?? "";
        expect(output).toContain("dir/a.txt");
        expect(output).toContain("dir/z.txt");
        expect(output).not.toContain("skip");
      }],
      ["follow-up hardening", "refuses a directory member final symlink even when external is allowed", async ({ root, outside, sb }: Fixture) => {
        await H.writeArchive(root, "dir.cpio", H.encodeCpio([{ name: "dir", mode: 0o040755, directory: true }]));
        await H.trap(root, outside, "dir");
        const run: GatedRun = await H.run(cpioTool, { mode: "extract", archive: "dir.cpio", directory: "out" }, sb, "archive");
        H.noRequest(run, "out/dir");
        await H.file(path.join(outside, "target.txt"), "outside-original");
        await H.link(path.join(root, "out/dir"));
      }],
      ...PREFLIGHT_CASES.map((testCase: ArchiveCase) : Test => ["final review hardening",
        `plans every ${testCase.label} extraction target before writing`,
        async ({ root, sb }: Fixture) => {
          await fs.writeFile(path.join(root, "a"), "a");
          await fs.writeFile(path.join(root, "b"), "b");
          await H.run(testCase.createSpec, testCase.create, sb);
          const action: string = H.action(testCase.label);
          const denied: GatedRun = await runGated(
            testCase.extractSpec,
            testCase.extract,
            sb,
            (request: PermissionAssertInput) : boolean => request.action === action && request.resources.includes("out/b"),
          );
          expect((denied.error as Error).message).toBe("permission denied by test");
          const memberRequest: PermissionAssertInput | undefined = denied.requests.find(
            (request: PermissionAssertInput) : boolean => request.action === action && request.resources.includes("out/b"),
          );
          expect(memberRequest?.resources).toEqual(expect.arrayContaining(["out/a", "out/b"]));
          for (const member of ["out/a", "out/b"]) await H.missing(path.join(root, member));
        }]),
      ...FILE_LINK_CASES.map((testCase: ArchiveCase) : Test => ["final review hardening", `refuses a ${testCase.label} file destination final symlink`, async ({ root, outside, outsideFile, sb }: Fixture) => {
          const member: string = testCase.label === "ar" ? "source" : "file";
          if (testCase.label === "ar") await fs.writeFile(path.join(root, member), "x");
          await H.run(testCase.createSpec, testCase.create, sb);
          await fs.mkdir(path.join(root, "out"));
          await fs.symlink(outsideFile, path.join(root, "out", member));
          H.noRequest(await H.run(testCase.extractSpec, testCase.extract, sb, "archive"), `out/${member}`);
          await H.file(outsideFile, "outside-original");
          await H.link(path.join(root, "out", member));
          expect(await fs.readdir(outside)).toEqual(["target.txt"]);
        }]),
      ...DIRECTORY_LINK_CASES.map((testCase: ArchiveCase) : Test => ["final review hardening",
        `refuses a ${testCase.label} directory destination final symlink`,
        async ({ root, outside, outsideFile, sb }: Fixture) => {
          await fs.mkdir(path.join(root, "dir"));
          await H.run(testCase.createSpec, testCase.create, sb);
          await H.trap(root, outside, "dir");
          await H.run(testCase.extractSpec, testCase.extract, sb, "archive");
          const trapped: string = path.join(root, "out/dir");
          await H.link(trapped);
          await H.file(outsideFile, "outside-original");
        }]),
      ["final review hardening", "refuses an archive symlink entry over an existing destination", async (fixture: Fixture) => {
        const { root, sb }: Fixture = fixture;
        await H.writeArchive(root, "symlink.cpio", H.encodeCpio([{ name: "link", mode: 0o120777, target: "target" }]));
        await fs.mkdir(path.join(root, "out"));
        await fs.writeFile(path.join(root, "out/link"), "keep");
        await H.run(cpioTool, { mode: "extract", archive: "symlink.cpio", directory: "out" }, sb, "archive");
        await H.file(path.join(root, "out/link"), "keep");
        await H.link(path.join(root, "out/link"), false);
      }],
      ["final review hardening", "emits safe cpio names for nested and external sources", async (fixture: Fixture) => {
        await fs.mkdir(path.join(fixture.root, "dir/sub"), { recursive: true });
        await fs.writeFile(path.join(fixture.root, "dir/sub/file"), "nested");
        expect(await H.cpioNames(fixture.sb, "nested.cpio", ["dir/sub"])).toBe("dir/sub\ndir/sub/file\n");
        await H.run(cpioTool, { mode: "extract", archive: "nested.cpio", directory: "out" }, fixture.sb);
        await H.file(path.join(fixture.root, "out/dir/sub/file"), "nested");
        expect(await H.cpioNames(fixture.sb, "external.cpio", [fixture.outsideFile])).toBe("target.txt\n");
        await H.run(cpioTool, { mode: "extract", archive: "external.cpio", directory: "external-out" }, fixture.sb);
        await H.file(path.join(fixture.root, "external-out/target.txt"), "outside-original");
        expect(await H.cpioNames(fixture.sb, "unsafe.cpio", [path.relative(fixture.root, fixture.outsideFile)])).toBe("target.txt\n");
      }],
      ["final review hardening", "validates cpio hex field boundaries", async () => {
        expect(hexField(0)).toBe("00000000");
        expect(hexField(0xffffffff)).toBe("ffffffff");
        for (const value of [-1, 1.5, Number.NaN, 0x100000000]) expect(() : string => hexField(value)).toThrowError(/out of range/);
      }],
      ...MODE_CASES.map((testCase: ArchiveCase) : Test => ["final review hardening",
        `strips setuid/setgid on ${testCase.label} extraction`,
        async ({ root, sb }: Fixture) => {
          const source: string = path.join(root, "setuid");
          await fs.writeFile(source, "#!/bin/sh\n");
          await fs.chmod(source, 0o6755);
          await H.mode(source, 0o6000, 0o7000);
          await H.createThenExtract(testCase, sb);
          const extracted: string = path.join(root, "out/setuid");
          await H.mode(extracted, 0, 0o7000);
          await H.file(extracted, "#!/bin/sh\n");
        }]),
      ["final review hardening", "aborts archive list collection, diff planning, and pipe stages", async ({ root, sb }: Fixture) => {
        await fs.writeFile(path.join(root, "a"), "a");
        await fs.writeFile(path.join(root, "b"), "b");
        await H.run(tarTool, { mode: "create", archive: "list.tar", paths: ["a", "b"] }, sb);
        await H.run(zipTool, { archive: "list.zip", paths: ["a", "b"] }, sb);
        const preAborted: AbortController = new AbortController();
        preAborted.abort();
        await H.interrupted(tarTool, { mode: "list", archive: "list.tar" }, sb, preAborted.signal);
        let checks: number = 0;
        const midSignal: AbortSignal = {
          get aborted() : boolean {
            return checks++ >= 1;
          },
        } as AbortSignal;
        const midList: GatedRun = await runGated(tarTool, { mode: "list", archive: "list.tar" }, sb, undefined, { signal: midSignal });
        expect(midList.error).toMatchObject({ code: "interrupted" });
        await H.interrupted(unzipTool, { archive: "list.zip", mode: "list" }, sb, preAborted.signal);
        await fs.mkdir(path.join(root, "left"));
        await fs.mkdir(path.join(root, "right"));
        await fs.writeFile(path.join(root, "left/f"), "x");
        await fs.writeFile(path.join(root, "right/f"), "x");
        await H.interrupted(diffTool, { left: "left", right: "right", recursive: true }, sb, preAborted.signal);
        await H.interrupted(pipeTool, { stages: [{ tool: "rev" }], input: "x\n", output: "pipe-out" }, sb, preAborted.signal);
        await H.missing(path.join(root, "pipe-out"));
      }],
      ["final review hardening", "preserves empty pipe output for a non-Buffer stage result", async ({ root, sb }: Fixture) => {
        const mutable: { run: typeof teeTool.run } = teeTool as unknown as { run: typeof teeTool.run };
        const original: typeof teeTool.run = mutable.run;
        mutable.run = (async () : Promise<{ stdout: Buffer; exitCode: 0; metadata: Record<string, unknown>; }> => ({
          stdout: undefined as unknown as Buffer,
          exitCode: 0,
          metadata: {},
        })) as typeof teeTool.run;
        try {
          const run: GatedRun = await H.run(pipeTool, { stages: [{ tool: "tee", args: { content: "x" } }], input: "y\n", output: "empty-out" }, sb);
          expect(run.result?.stdout.toString()).toBe("");
          await H.file(path.join(root, "empty-out"), "");
        } finally {
          mutable.run = original;
        }
      }],
      ...DIRECTORY_LABELS.map((label: FormatLabel) : Test => ["final semantic hardening",
        `rejects ${label} members beneath an archive-created symlink`,
        async ({ root, outside, sb }: Fixture) => {
          const archive: string = H.archiveOf(label, "symlink");
          await H.writeArchive(root, archive, await H.encode(label, H.symlinkMembers("")));
          await H.trap(root, outside, "sub");
          await H.run(FORMATS[label].extractSpec, H.extractOf(label, archive), sb, "archive");
          const planted: string = path.join(outside, "pwn");
          await H.missing(path.join(root, "out/link"));
          await H.missing(planted);
          await H.file(path.join(outside, "target.txt"), "outside-original");
        }]),
      ["final semantic hardening", "rejects a tar symlink ancestor after strip-components canonicalization", async ({ root, outside, sb }: Fixture) => {
        await H.writeArchive(root, "strip.tar", await H.encode("tar", H.symlinkMembers("prefix")));
        await H.trap(root, outside, "sub");
        await H.run(tarTool, { mode: "extract", archive: "strip.tar", directory: "out", stripComponents: 1 }, sb, "archive");
        await H.missing(path.join(root, "out/link"));
        await H.missing(path.join(outside, "pwn"));
      }],
      ["final semantic hardening", "rejects canonical and duplicate archive symlink collisions", async ({ root, outside, sb }: Fixture) => {
        await H.symlinkArchive(root, "canonical.cpio", "a/./link", "a/link/file", "sub");
        await H.symlinkArchive(root, "duplicate.cpio", "link", "link", "sub");
        await H.trap(root, outside, "sub");
        for (const archive of ["canonical.cpio", "duplicate.cpio"]) {
          await H.run(cpioTool, { mode: "extract", archive, directory: "out" }, sb, "archive");
          await H.missing(path.join(root, "out/link"));
        }
        await H.missing(path.join(outside, "pwn"));
      }],
      ["final semantic hardening", "applies safe ZIP defaults when Unix mode bits are absent", async ({ root, sb }: Fixture) => {
        const members: readonly Member[] = [
          { name: "dos.txt", mode: 0, data: Buffer.from("dos") },
          { name: "dosdir/", mode: 0, directory: true },
        ];
        await H.writeArchive(root, "dos.zip", await H.encodeZip(members));
        await H.run(unzipTool, { archive: "dos.zip", directory: "out" }, sb);
        await H.mode(path.join(root, "out/dos.txt"), 0o644);
        await H.mode(path.join(root, "out/dosdir"), 0o755);
        await H.file(path.join(root, "out/dos.txt"), "dos");
      }],
      ...DIRECTORY_MODE_CASES.map((testCase: ArchiveCase) : Test => ["final semantic hardening",
        `applies private and sticky directory modes on ${testCase.label} extraction`,
        async ({ root, sb }: Fixture) => {
          await fs.mkdir(path.join(root, "src/private"), { recursive: true });
          await fs.mkdir(path.join(root, "src/sticky"), { recursive: true });
          await fs.writeFile(path.join(root, "src/private/only-owner"), "x");
          await fs.writeFile(path.join(root, "src/sticky/shared"), "x");
          await fs.chmod(path.join(root, "src/private"), 0o700);
          await fs.chmod(path.join(root, "src/sticky"), 0o1777);
          await H.createThenExtract(testCase, sb);
          await H.mode(path.join(root, "out/src/private"), 0o700);
          await H.mode(path.join(root, "out/src/sticky"), 0o1755);
          for (const name of ["private/only-owner", "sticky/shared"]) await H.file(path.join(root, "out/src", name), "x");
        }]),
      ["final semantic hardening", "applies only the last duplicate directory mode", async ({ root, sb }: Fixture) => {
        const aliases: readonly (readonly [string, string, string])[] = [
          ["duplicate-dir.cpio", "out", "d"],
          ["alias-dir.cpio", "alias-out", "./d"],
        ];
        for (const [archive, directory, alias] of aliases) {
          const members: readonly Member[] = [{ name: "d", mode: 0o040300, directory: true }, { name: alias, mode: 0o040755, directory: true }];
          await H.writeArchive(root, archive, H.encodeCpio(members));
          await H.run(cpioTool, { mode: "extract", archive, directory }, sb);
          await H.mode(path.join(root, directory, "d"), 0o755);
        }
      }],
      ["final semantic hardening", "updates an existing unreadable directory mode", async ({ root, sb }: Fixture) => {
        await H.writeArchive(root, "unreadable.cpio", H.encodeCpio([{ name: "d", mode: 0o040755, directory: true }]));
        await fs.mkdir(path.join(root, "out/d"), { recursive: true });
        await fs.chmod(path.join(root, "out/d"), 0o311);
        await H.run(cpioTool, { mode: "extract", archive: "unreadable.cpio", directory: "out" }, sb);
        await H.mode(path.join(root, "out/d"), 0o755);
      }],
      ["final semantic hardening", "never chmods a symlink target through the directory helper", async ({ root, outside }: Fixture) => {
        const outsideDir: string = path.join(outside, "mode-target");
        await fs.mkdir(outsideDir);
        await fs.chmod(outsideDir, 0o700);
        await H.dirLink(path.join(root, "dir-link"), outsideDir);
        await expect(chmodDirectoryNoFollow(path.join(root, "dir-link"), 0o755)).rejects.toBeInstanceOf(Error);
        await H.mode(outsideDir, 0o700);
      }],
      ["final semantic hardening", "applies umask to archive file modes and preserves explicit 0000", async ({ root, sb }: Fixture) => {
        expect(safeMode(0o666, 0o022)).toBe(0o644);
        expect(safeMode(0o777, 0o022)).toBe(0o755);
        expect(safeMode(0, 0o022)).toBe(0);
        expect(safeDirectoryMode(0o1777, 0o022)).toBe(0o1755);
        const cpioMembers: readonly Member[] = [
          { name: "file666", mode: 0o100666, data: Buffer.from("x") },
          { name: "file777", mode: 0o100777, data: Buffer.from("x") },
          { name: "file000", mode: 0o100000, data: Buffer.from("x") },
        ];
        await H.writeArchive(root, "umask.cpio", H.encodeCpio(cpioMembers));
        await H.run(cpioTool, { mode: "extract", archive: "umask.cpio", directory: "cpio-out" }, sb);
        await H.modes(root, "cpio-out", [["file666", 0o644], ["file777", 0o755], ["file000", 0]]);
        await H.writeArchive(root, "umask.tar", H.tarModeArchive([0o666, 0o777, 0]));
        await H.run(tarTool, { mode: "extract", archive: "umask.tar", directory: "tar-out" }, sb);
        await H.modes(root, "tar-out", [["file0", 0o644], ["file1", 0o755], ["file2", 0]]);
      }],
      ["final semantic hardening", "applies archive modes through the open handle and keeps contents", async ({ root, sb }: Fixture) => {
        await fs.writeFile(path.join(root, "file"), "new");
        await fs.chmod(path.join(root, "file"), 0o666);
        await H.run(tarTool, { mode: "create", archive: "handle.tar", paths: ["file"] }, sb);
        await fs.mkdir(path.join(root, "out"));
        await fs.writeFile(path.join(root, "out/file"), "old");
        await fs.chmod(path.join(root, "out/file"), 0o600);
        await H.run(tarTool, { mode: "extract", archive: "handle.tar", directory: "out" }, sb);
        await H.file(path.join(root, "out/file"), "new");
        await H.mode(path.join(root, "out/file"), 0o644);
        await fs.writeFile(path.join(root, "zfile"), "zip-new");
        await fs.chmod(path.join(root, "zfile"), 0o666);
        await H.run(zipTool, { archive: "handle.zip", paths: ["zfile"] }, sb);
        await fs.writeFile(path.join(root, "out/zfile"), "zip-old");
        await fs.chmod(path.join(root, "out/zfile"), 0o600);
        await H.run(unzipTool, { archive: "handle.zip", directory: "out", overwrite: true }, sb);
        await H.file(path.join(root, "out/zfile"), "zip-new");
        await H.mode(path.join(root, "out/zfile"), 0o644);
      }],
      ["final semantic hardening", "reports directory handle chmod errors", async ({ root }: Fixture) => {
        await expect(chmodDirectoryNoFollow(path.join(root, "missing"), 0o755)).rejects.toMatchObject({ code: "not-found" });
      }],
      ["final semantic hardening", "skips duplicate ZIP members with noOverwrite", async ({ root, sb }: Fixture) => {
        const members: readonly Member[] = [
          { name: "dup.txt", mode: 0o100644, data: Buffer.from("first") },
          { name: "dup.txt", mode: 0o100644, data: Buffer.from("second") },
        ];
        await H.writeArchive(root, "duplicate.zip", await H.encodeZip(members));
        const run: GatedRun = await H.run(unzipTool, { archive: "duplicate.zip", directory: "out", noOverwrite: true }, sb);
        await H.file(path.join(root, "out/dup.txt"), "first");
        expect(run.result?.metadata.members).toEqual(["dup.txt"]);
      }],
      ["archive read permission", "gates tar list and extract on the resolved archive target", async ({ root, outside, sb }: Fixture) => {
        await H.run(tarTool, { mode: "create", archive: "real.tar", input: "x", member: "file" }, sb);
        await H.externalArchive(root, outside, "real.tar");
        H.external(await H.deniedRun(tarTool, { mode: "list", archive: "archive.tar" }, sb), outside);
        H.external(await H.deniedRun(tarTool, { mode: "extract", archive: "archive.tar", directory: "out" }, sb), outside);
        await H.missing(path.join(root, "out/file"));
      }],
      ["archive read permission", "gates unzip list on the resolved archive target", async ({ root, outside, sb }: Fixture) => {
        await H.run(zipTool, { archive: "real.zip", input: "x", member: "file" }, sb);
        await H.externalArchive(root, outside, "real.zip");
        H.external(await H.deniedRun(unzipTool, { archive: "archive.zip", mode: "list" }, sb), outside);
      }],
      ...EXTRACTION_CASES.map((testCase: ArchiveCase) : Test => ["archive extraction escapes",
        `gates a ${testCase.label} extraction root symlink and a child symlink escape`,
        async (fixture: Fixture) => {
          await H.run(testCase.createSpec, testCase.create, fixture.sb);
          await H.rootAndChild(testCase, fixture);
        }]),
      ["archive extraction escapes", "rejects a child symlink that leaves the extraction root but stays in the sandbox", async ({ root, sb }: Fixture) => {
        await H.run(cpioTool, { mode: "create", archive: "inside.cpio", input: "x", member: "dir/file" }, sb);
        await fs.mkdir(path.join(root, "inside-target"));
        await H.trap(root, path.join(root, "inside-target"), "dir");
        await H.run(cpioTool, { mode: "extract", archive: "inside.cpio", directory: "out" }, sb, "archive");
        await H.missing(path.join(root, "inside-target/file"));
      }],
      ["archive extraction escapes", "gates an ar extraction root symlink and a child symlink escape", async (fixture: Fixture) => {
        await H.writeArchive(fixture.root, "case.a", H.arArchive("dir/file", Buffer.from("x")));
        await H.rootAndChild(H.row("ar", "case", {}), fixture);
      }],
      ["archive extraction escapes", "rejects absolute and traversing cpio symlink targets before writing beneath them", async ({ root, outside, sb }: Fixture) => {
        const outsideTarget: string = path.join(outside, "pwn");
        await H.symlinkArchive(root, "absolute.cpio", "link", "link/pwn", outsideTarget);
        await H.symlinkArchive(root, "traverse.cpio", "link", "link/pwn", "../../pwn");
        await H.symlinkArchive(root, "empty-link.cpio", "link", "link/pwn", "");
        await H.run(cpioTool, { mode: "extract", archive: "empty-link.cpio", directory: "out" }, sb, "archive");
        await H.missing(path.join(root, "out/link"));
        await H.run(cpioTool, { mode: "extract", archive: "absolute.cpio", directory: "out" }, sb, "archive");
        await H.missing(outsideTarget);
        await H.run(cpioTool, { mode: "extract", archive: "traverse.cpio", directory: "out" }, sb, "archive");
        await H.missing(path.join(outside, "pwn"));
      }],
      ["symlink read permission", "gates grep on the resolved external file before reading", async (fixture: Fixture) => {
        await fs.symlink(fixture.outsideFile, path.join(fixture.root, "secret"));
        const denied: GatedRun = await H.untouched(grepTool, { pattern: "outside", paths: ["secret"] }, fixture);
        expect(H.requested(denied, "external_directory")).toContain(`${fixture.outside}/*`);
        const allowed: GatedRun = await H.run(grepTool, { pattern: "outside", paths: ["secret"] }, fixture.sb);
        expect(allowed.result?.stdout.toString()).toContain("outside-original");
        expect(H.requested(allowed, "fs_grep")).toContain(fixture.outsideFile);
      }],
      ["symlink read permission", "gates diff on resolved file symlinks and recursive symlink children", async (fixture: Fixture) => {
        const { root, outside, outsideFile, sb }: Fixture = fixture;
        await fs.writeFile(path.join(root, "local"), "local\n");
        await fs.symlink(outsideFile, path.join(root, "secret"));
        H.external(await H.deniedRun(diffTool, { left: "secret", right: "local" }, sb), outside);
        await fs.mkdir(path.join(root, "left"));
        await fs.mkdir(path.join(root, "right"));
        await fs.symlink(outsideFile, path.join(root, "left/secret"));
        await fs.writeFile(path.join(root, "right/secret"), "different\n");
        H.external(await H.deniedRun(diffTool, { left: "left", right: "right", recursive: true }, sb), outside);
        await H.file(outsideFile, "outside-original");
        await fs.writeFile(path.join(root, "target"), "same\n");
        await fs.rm(path.join(root, "left/secret"));
        await fs.symlink(path.join(root, "target"), path.join(root, "left/secret"));
        await fs.writeFile(path.join(root, "right/secret"), "same\n");
        const allowed: GatedRun = await H.run(diffTool, { left: "left", right: "right", recursive: true }, sb);
        expect(allowed.result?.exitCode).toBe(0);
      }],
      ["archive decoder hardening", "rejects an ar member size that would not advance the offset", async ({ root, sb }: Fixture) => {
        const headers: readonly (readonly [string, string])[] = [
          ["negative.a", H.arHeader("a", "-60")],
          ["blank-size.a", H.arHeader("a", "")],
          ["bad-mode.a", H.arHeader("a", "0", { mode: "99999999" })],
        ];
        for (const [archive, header] of headers) {
          await H.writeArchive(root, archive, Buffer.from(["!<arch>\n", header].join(""), "ascii"));
          await H.run(arTool, { mode: "list", archive }, sb, "archive");
        }
      }, 2_000],
      ["archive decoder hardening", "reads a GNU-compatible hexadecimal newc fixture and rejects invalid fields", async ({ root, sb }: Fixture) => {
        await H.writeArchive(root, "gnu.cpio", GNU_HEX_CPIO);
        const list: GatedRun = await runGated(cpioTool, { mode: "list", archive: "gnu.cpio" }, sb);
        expect(list.result?.stdout.toString()).toBe("hello.txt\n");
        await H.run(cpioTool, { mode: "extract", archive: "gnu.cpio", directory: "out" }, sb);
        await H.file(path.join(root, "out/hello.txt"), "hi\n");
        await H.cpioRejected(root, sb, "bad-field.cpio", H.patched(GNU_HEX_CPIO, 14, "zzzzzzzz"));
        const patches: readonly (readonly [string, number, string])[] = [
          ["bad-mode.cpio", 14, "00000001"],
          ["zero-mode.cpio", 14, "00000000"],
          ["bad-size.cpio", 6 + 6 * 8, "ffffffff"],
          ["bad-name-size.cpio", 6 + 11 * 8, "00000000"],
        ];
        for (const [name, offset, value] of patches) await H.cpioRejected(root, sb, name, H.patched(GNU_HEX_CPIO, offset, value));
        await H.cpioRejected(root, sb, "unpadded.cpio", H.newcEntry("file", Buffer.from("abc")).subarray(0, -1));
        await H.cpioRejected(root, sb, "trailing-junk.cpio", Buffer.concat([Buffer.from(GNU_HEX_CPIO), Buffer.from("x")]));
        const zeroed: Buffer = H.patched(Buffer.alloc(110, 0x30), 0, "070701");
        await H.cpioRejected(root, sb, "empty-bad-name.cpio", zeroed);
        await H.cpioRejected(root, sb, "empty-hex-name.cpio", H.patched(zeroed, 6 + 11 * 8, "ffffffff"));
      }],
      ["archive decoder hardening", "reads static legacy-octal old-padding newc archives, including an empty archive", async ({ root, sb }: Fixture) => {
        await H.writeArchive(root, "legacy.cpio", LEGACY_OCTAL_CPIO);
        const list: GatedRun = await runGated(cpioTool, { mode: "list", archive: "legacy.cpio" }, sb);
        expect(list.error).toBeUndefined();
        expect(list.result?.stdout.toString()).toBe("legacy.txt\n");
        await H.run(cpioTool, { mode: "extract", archive: "legacy.cpio", directory: "out" }, sb);
        await H.file(path.join(root, "out/legacy.txt"), "old\n");
        await H.writeArchive(root, "empty-legacy.cpio", LEGACY_EMPTY_CPIO);
        const empty: GatedRun = await runGated(cpioTool, { mode: "list", archive: "empty-legacy.cpio" }, sb);
        expect(empty.error).toBeUndefined();
        expect(empty.result?.stdout.toString()).toBe("\n");
        expect(empty.result?.metadata).toMatchObject({ members: 0 });
      }],
      ["archive decoder hardening", "maps a directory member creation failure to an archive error", async ({ root, sb }: Fixture) => {
        await H.writeArchive(root, "dir.cpio", H.encodeCpio([{ name: "dir", mode: 0o040755, directory: true }]));
        await fs.mkdir(path.join(root, "out"));
        await fs.writeFile(path.join(root, "out/dir"), "blocker");
        await H.run(cpioTool, { mode: "extract", archive: "dir.cpio", directory: "out" }, sb, "exists");
      }],
      ["archive decoder hardening", "round-trips a member larger than 16 MiB through hexadecimal newc fields", async ({ root, sb }: Fixture) => {
        const size: number = 16 * 1024 * 1024 + 1;
        const data: Buffer = Buffer.alloc(size, 0x61);
        data[0] = 0x53;
        data[size - 1] = 0x45;
        await fs.writeFile(path.join(root, "big"), data);
        await H.run(cpioTool, { mode: "create", archive: "big.cpio", paths: ["big"] }, sb);
        const header: Buffer = (await fs.readFile(path.join(root, "big.cpio"))).subarray(0, 110);
        expect(header.subarray(6 + 6 * 8, 6 + 7 * 8).toString("ascii")).toBe(size.toString(16).padStart(8, "0"));
        await H.run(cpioTool, { mode: "extract", archive: "big.cpio", directory: "out" }, sb);
        const roundTrip: Buffer = await fs.readFile(path.join(root, "out/big"));
        expect(roundTrip.length).toBe(size);
        expect(roundTrip[0]).toBe(0x53);
        expect(roundTrip[size - 1]).toBe(0x45);
      }, 30_000],
      ["archive decoder hardening", "rejects alphabetic and numeric suffix overflow before writing any chunk", async ({ root, sb }: Fixture) => {
        await fs.writeFile(path.join(root, "data"), "x".repeat(677));
        await H.run(splitTool, { input: "data", prefix: "s", bytes: 1, suffixLength: 2 }, sb, "invalid");
        expect((await fs.readdir(root)).filter((name: string) : boolean => name.startsWith("s"))).toEqual([]);
        await fs.writeFile(path.join(root, "small"), "x".repeat(11));
        await H.run(splitTool, { input: "small", prefix: "n", bytes: 1, suffixLength: 1, numeric: true }, sb, "invalid");
        expect((await fs.readdir(root)).filter((name: string) : boolean => name.startsWith("n"))).toEqual([]);
        const numeric: GatedRun = await H.run(splitTool, { input: "small", prefix: "m", bytes: 2, suffixLength: 1, numeric: true }, sb);
        expect(numeric.result?.metadata.chunks).toBe(6);
        const names: string[] = (await fs.readdir(root)).filter((name: string) : boolean => name.startsWith("m")).sort();
        expect(names).toHaveLength(6);
        expect(names[0]).toBe("m0");
        expect(names).toContain("m5");
      }, 30_000],
];

const GROUP_TITLES: readonly string[] = [...new Set(TESTS.map(([group]) : string => group))];

for (const title of GROUP_TITLES) {
  describe(title, () : void => {
    for (const [group, name, body, timeout] of TESTS) {
      if (group === title) it(name, async () : Promise<void> => { await body(await H.fixture()); }, timeout);
    }
  });
}
