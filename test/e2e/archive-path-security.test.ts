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

/** A sandbox root plus an external directory and its target file. */
interface Fixture {
  readonly root: string;
  readonly outside: string;
  readonly outsideFile: string;
  readonly sb: Sandbox;
}

/** Archive formats covered by the create/extract tables. */
type FormatLabel = "tar" | "zip" | "cpio" | "ar";

/** One member of a synthetic archive fixture. */
interface Member {
  readonly name: string;
  readonly mode: number;
  readonly data?: Buffer;
  readonly target?: string;
  readonly directory?: boolean;
}

/** Metadata for one archive format. */
interface Format {
  readonly extension: string;
  readonly createSpec: AnySpec;
  readonly extractSpec: AnySpec;
  /** Whether create and extract inputs take an explicit `mode`. */
  readonly explicitMode: boolean;
}

/** One archive create/extract case. */
interface ArchiveCase {
  readonly label: FormatLabel;
  readonly createSpec: AnySpec;
  readonly create: Record<string, unknown>;
  readonly extractSpec: AnySpec;
  readonly extract: Record<string, unknown>;
}

const FORMATS: Record<FormatLabel, Format> = {
  tar: { extension: "tar", createSpec: tarTool, extractSpec: tarTool, explicitMode: true },
  zip: { extension: "zip", createSpec: zipTool, extractSpec: unzipTool, explicitMode: false },
  cpio: { extension: "cpio", createSpec: cpioTool, extractSpec: cpioTool, explicitMode: true },
  ar: { extension: "a", createSpec: arTool, extractSpec: arTool, explicitMode: true },
};

const ALL_LABELS: readonly FormatLabel[] = ["tar", "zip", "cpio", "ar"];

const DIRECTORY_LABELS: readonly FormatLabel[] = ["tar", "zip", "cpio"];

/**
 * Denies external directory access.
 *
 * @param request - Permission request.
 * @returns Whether the request is denied.
 */
const denyExternal: (request: PermissionAssertInput) => boolean = (request: PermissionAssertInput): boolean => request.action === "external_directory";

/**
 * Creates a fixture root plus an external directory with a target file.
 *
 * @returns The fixture.
 */
async function setup(): Promise<Fixture> {
  const root: string = await makeRoot("fs-sec-archive-");
  const outside: string = await makeRoot("fs-sec-archive-out-");
  runtimeRoots().push(root, outside);
  const outsideFile: string = path.join(outside, "target.txt");
  await fs.writeFile(outsideFile, "outside-original");
  return {
    root,
    outside,
    outsideFile,
    sb: await Sandbox.create(root),
  };
}

/**
 * Asserts a run was rejected by the external-directory denial.
 *
 * @param run - Run rejected by the recording gate.
 */
function expectDenied(run: GatedRun): void {
  expect(run.error).toBeInstanceOf(Error);
  expect((run.error as Error).message).toBe("permission denied by test");
  expect(run.requests).toContainEqual(expect.objectContaining({ action: "external_directory" }));
}

/**
 * Lists the resources requested for one action.
 *
 * @param run - Run whose request log is filtered.
 * @param action - Action to collect.
 * @returns Requested resources.
 */
function resources(run: GatedRun, action: string): string[] {
  return run.requests
    .filter((request: PermissionAssertInput) : boolean => request.action === action)
    .flatMap((request: PermissionAssertInput) : string[] => request.resources);
}

/**
 * Asserts the external-directory denial and the outside resource it names.
 *
 * @param run - Run rejected by the recording gate.
 * @param outside - External root that must appear in the request.
 */
function expectExternalDenial(run: GatedRun, outside: string): void {
  expectDenied(run);
  expect(resources(run, "external_directory")).toContain(`${outside}/*`);
}

/**
 * Asserts that no permission request named a resource.
 *
 * @param run - Run to inspect for the resource.
 * @param resource - Forbidden resource.
 */
function expectNoRequest(run: GatedRun, resource: string): void {
  expect(run.requests.every((request: PermissionAssertInput) : boolean => !request.resources.includes(resource))).toBe(true);
}

/**
 * Asserts file contents.
 *
 * @param target - File to read.
 * @param content - Expected text.
 */
async function expectFile(target: string, content: string): Promise<void> {
  expect(await fs.readFile(target, "utf8")).toBe(content);
}

/**
 * Asserts the full permission mode of a path.
 *
 * @param target - Path to inspect.
 * @param mode - Expected mode.
 * @param mask - Bits to compare; defaults to the permission bits.
 */
async function expectMode(target: string, mode: number, mask: number = 0o7777): Promise<void> {
  expect((await fs.stat(target)).mode & mask).toBe(mode);
}

/**
 * Asserts the modes of several members below one output directory.
 *
 * @param root - Fixture root.
 * @param directory - Output directory name.
 * @param entries - Member name and expected mode pairs.
 */
async function expectModes(root: string, directory: string, entries: readonly (readonly [string, number])[]): Promise<void> {
  for (const [name, mode] of entries) await expectMode(path.join(root, directory, name), mode);
}

/**
 * Asserts whether a path is a symbolic link.
 *
 * @param target - Path to inspect.
 * @param value - Expected state.
 */
async function expectLink(target: string, value: boolean = true): Promise<void> {
  expect((await fs.lstat(target)).isSymbolicLink()).toBe(value);
}

/**
 * Asserts a path is absent without following symlinks.
 *
 * @param target - Path to test.
 */
async function expectMissing(target: string): Promise<void> {
  expect(await pathExists(target)).toBe(false);
}

/**
 * Creates a directory symlink.
 *
 * @param link - Link to create.
 * @param target - Link target.
 */
async function linkDirectory(link: string, target: string): Promise<void> {
  await fs.symlink(target, link, "dir");
}

/**
 * Asserts a run succeeded.
 *
 * @param run - Gated run.
 * @returns The accepted run.
 */
function expectOk(run: GatedRun): GatedRun {
  expect(run.error).toBeUndefined();
  return run;
}

/**
 * Asserts a run failed with a stable error code.
 *
 * @param run - Gated run.
 * @param code - Expected error code.
 * @returns The rejected run.
 */
function expectErr(run: GatedRun, code: string): GatedRun {
  expect(run.error).toMatchObject({ code });
  return run;
}

/**
 * Runs a tool with external-directory access denied.
 *
 * @param spec - Tool whose external requests must be rejected.
 * @param input - Raw tool input.
 * @param sb - Sandbox.
 * @returns Run with every external request rejected.
 */
async function gatedDenied(spec: AnySpec, input: unknown, sb: Sandbox): Promise<GatedRun> {
  return runGated(spec, input, sb, denyExternal);
}

/**
 * Runs a tool with external access denied and asserts the outside file survives.
 *
 * @param spec - Tool under test.
 * @param input - Input handed to the tool.
 * @param fixture - Sandbox and outside paths.
 * @returns Run rejected before touching the outside file.
 */
async function deniedUntouched(spec: AnySpec, input: unknown, fixture: Fixture): Promise<GatedRun> {
  const run: GatedRun = await gatedDenied(spec, input, fixture.sb);
  expectExternalDenial(run, fixture.outside);
  await expectFile(fixture.outsideFile, "outside-original");
  return run;
}

/**
 * Runs several denials against one fixture.
 *
 * @param pairs - Tool and input pairs.
 * @param fixture - Fixture.
 */
async function deniedEach(pairs: readonly (readonly [AnySpec, Record<string, unknown>])[], fixture: Fixture): Promise<void> {
  for (const [spec, input] of pairs) await deniedUntouched(spec, input, fixture);
}

/**
 * Runs a tool with a pre-aborted signal and requires `interrupted`.
 *
 * @param spec - Tool that must honour cancellation.
 * @param input - Raw tool input.
 * @param sb - Sandbox the tool runs in.
 * @param signal - Aborted signal.
 */
async function expectInterrupted(spec: AnySpec, input: unknown, sb: Sandbox, signal: AbortSignal): Promise<void> {
  const run: GatedRun = await runGated(spec, input, sb, undefined, { signal });
  expect(run.error).toMatchObject({ code: "interrupted" });
}

/**
 * Registers one test that runs its body against a fresh fixture.
 *
 * @param title - Test title.
 * @param body - Test body.
 * @param timeout - Optional timeout in milliseconds.
 */
function scenario(title: string, body: (fixture: Fixture) => Promise<void>, timeout?: number): void {
  it(title, async () : Promise<void> => {
    await body(await setup());
  }, timeout);
}

/**
 * Registers one test per table row, each with a fresh fixture.
 *
 * @param rows - Table rows.
 * @param title - Title builder for one row.
 * @param body - Test body for one row.
 */
function each<T>(rows: readonly T[], title: (row: T) => string, body: (row: T, fixture: Fixture) => Promise<void>): void {
  for (const row of rows) {
    it(title(row), async () : Promise<void> => {
      await body(row, await setup());
    });
  }
}

/**
 * Adds the explicit `mode` field when the format needs one.
 *
 * @param format - Format metadata.
 * @param mode - Create or extract mode.
 * @param input - Input fields.
 * @returns Tool input.
 */
function withMode(format: Format, mode: "create" | "extract", input: Record<string, unknown>): Record<string, unknown> {
  return format.explicitMode ? { mode, ...input } : input;
}

/**
 * Builds an archive file name for a base name and format.
 *
 * @param label - Archive format.
 * @param base - Base name without extension.
 * @returns File name with the format extension.
 */
function archiveName(label: FormatLabel, base: string): string {
  return `${base}.${FORMATS[label].extension}`;
}

/**
 * Builds an extract input for one format.
 *
 * @param label - Format to extract with.
 * @param archive - Name of the archive to read.
 * @param extra - Extra input fields.
 * @returns Extract input.
 */
function extractInput(label: FormatLabel, archive: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return withMode(FORMATS[label], "extract", { archive, directory: "out", ...extra });
}

/**
 * Builds one create/extract case row.
 *
 * @param label - Archive format.
 * @param base - Archive base name without extension.
 * @param create - Extra create input fields.
 * @param extract - Extra extract input fields.
 * @returns The case row.
 */
function pair(label: FormatLabel, base: string, create: Record<string, unknown>, extract: Record<string, unknown> = {}): ArchiveCase {
  const archive: string = archiveName(label, base);
  return {
    label,
    createSpec: FORMATS[label].createSpec,
    create: withMode(FORMATS[label], "create", { archive, ...create }),
    extractSpec: FORMATS[label].extractSpec,
    extract: extractInput(label, archive, extract),
  };
}

/**
 * Builds one create/extract row per format.
 *
 * @param labels - Formats to include.
 * @param base - Archive base name.
 * @param create - Extra create input fields.
 * @returns Case rows.
 */
function sharedCases(labels: readonly FormatLabel[], base: string, create: Record<string, unknown>): ArchiveCase[] {
  return labels.map((label: FormatLabel) : ArchiveCase => pair(label, base, create));
}

/**
 * Builds the create input that writes an archive through a symlink.
 *
 * @param label - Archive format.
 * @param archive - Archive file name.
 * @returns Create input.
 */
function createInput(label: FormatLabel, archive: string): Record<string, unknown> {
  const body: Record<string, unknown> = label === "ar" ? { paths: ["member.txt"] } : { input: "x", member: "member" };
  return withMode(FORMATS[label], "create", { archive, ...body });
}

/**
 * Returns the permission action that extracts one archive format.
 *
 * @param label - Archive format.
 * @returns Permission action.
 */
function extractAction(label: FormatLabel): string {
  return label === "zip" ? "fs_unzip" : `fs_${label}`;
}

/**
 * Creates an archive with the tool and extracts it, requiring both to succeed.
 *
 * @param testCase - Archive case row.
 * @param sb - Sandbox.
 */
async function createAndExtract(testCase: ArchiveCase, sb: Sandbox): Promise<void> {
  await expectOk(await runGated(testCase.createSpec, testCase.create, sb));
  await expectOk(await runGated(testCase.extractSpec, testCase.extract, sb));
}

/**
 * Creates a tar archive and returns its member names.
 *
 * @param sb - Sandbox.
 * @param archive - Archive file name.
 * @param paths - Source paths.
 * @param directory - Optional source base directory.
 * @returns Member names.
 */
async function tarMembers(sb: Sandbox, archive: string, paths: readonly string[], directory: string | undefined): Promise<unknown> {
  const create: Record<string, unknown> = directory === undefined
    ? { mode: "create", archive, paths }
    : { mode: "create", archive, paths, directory };
  await expectOk(await runGated(tarTool, create, sb));
  const listed: GatedRun = await runGated(tarTool, { mode: "list", archive }, sb);
  return listed.result?.metadata?.members;
}

/**
 * Creates a cpio archive and returns its listed names.
 *
 * @param sb - Sandbox to create in.
 * @param archive - Cpio file name.
 * @param paths - Paths to add.
 * @returns Listed names.
 */
async function cpioNames(sb: Sandbox, archive: string, paths: readonly string[]): Promise<string> {
  await expectOk(await runGated(cpioTool, { mode: "create", archive, paths }, sb));
  const listed: GatedRun = await runGated(cpioTool, { mode: "list", archive }, sb);
  return listed.result?.stdout.toString() ?? "";
}

/**
 * Copies an archive outside the sandbox and links it back in.
 *
 * @param root - Fixture root.
 * @param outside - External directory.
 * @param archive - Archive file name inside the root.
 */
async function linkExternalArchive(root: string, outside: string, archive: string): Promise<void> {
  const external: string = path.join(outside, archive);
  await fs.copyFile(path.join(root, archive), external);
  await fs.symlink(external, path.join(root, `archive${path.extname(archive)}`));
}

/**
 * Asserts that a root extraction symlink and a child symlink are both denied.
 *
 * @param testCase - Row describing the archive under test.
 * @param fixture - Sandbox and outside paths.
 */
async function expectRootAndChildDenied(testCase: ArchiveCase, fixture: Fixture): Promise<void> {
  const { root, outside, sb }: Fixture = fixture;
  await linkDirectory(path.join(root, "out"), outside);
  expectDenied(await gatedDenied(testCase.extractSpec, testCase.extract, sb));
  await expectMissing(path.join(outside, "dir/file"));
  await fs.rm(path.join(root, "out"), { recursive: true, force: true });
  await fs.mkdir(path.join(root, "out"));
  await linkDirectory(path.join(root, "out/dir"), outside);
  const childLink: GatedRun = await gatedDenied(testCase.extractSpec, testCase.extract, sb);
  expectExternalDenial(childLink, outside);
  await expectFile(path.join(outside, "target.txt"), "outside-original");
  await expectMissing(path.join(outside, "file"));
}

/**
 * Writes archive bytes into the fixture root.
 *
 * @param root - Fixture root.
 * @param archive - Archive file name.
 * @param bytes - Archive bytes.
 */
async function writeFixture(root: string, archive: string, bytes: Buffer | Promise<Buffer>): Promise<void> {
  await fs.writeFile(path.join(root, archive), await bytes);
}

/**
 * Writes a cpio archive with a symlink member and a member beneath it.
 *
 * @param root - Fixture root.
 * @param archive - Archive file name.
 * @param link - Symlink member name.
 * @param child - Member name below the symlink.
 * @param target - Symlink target.
 */
async function writeSymlinkFixture(root: string, archive: string, link: string, child: string, target: string): Promise<void> {
  await writeFixture(root, archive, encodeCpio([
    { name: link, mode: 0o120777, target },
    { name: child, mode: 0o100644, data: Buffer.from("pwned") },
  ]));
}

/**
 * Builds the members for a `link` symlink and a file beneath it.
 *
 * @param prefix - Optional member prefix.
 * @returns Archive members.
 */
function symlinkMembers(prefix: string): Member[] {
  const base: string = prefix === "" ? "" : `${prefix}/`;
  return [
    { name: `${base}link`, mode: 0o120777, target: "sub" },
    { name: `${base}link/file`, mode: 0o100644, data: Buffer.from("pwned") },
  ];
}

/**
 * Returns the tar entry type for a member.
 *
 * @param member - Archive member.
 * @returns Tar entry type.
 */
function tarType(member: Member): "file" | "directory" | "symlink" {
  if (member.target !== undefined) return "symlink";
  if (member.directory === true) return "directory";
  return "file";
}

/**
 * Encodes members as a tar stream.
 *
 * @param members - Archive members.
 * @returns Tar bytes.
 */
async function encodeTar(members: readonly Member[]): Promise<Buffer> {
  const pack: tar.Pack = tar.pack();
  for (const member of members) {
    const type: string = tarType(member);
    const data: Buffer = member.data ?? Buffer.alloc(0);
    if (type === "symlink") {
      pack.entry({ name: member.name, type: "symlink", mode: member.mode, linkname: member.target ?? "" });
    } else {
      pack.entry({ name: member.name, type, mode: member.mode, size: data.length }, data);
    }
  }
  pack.finalize();
  return collect(pack as AsyncIterable<Buffer>);
}

/**
 * Encodes members as a zip archive.
 *
 * @param members - Members to store.
 * @returns Zip bytes.
 */
async function encodeZip(members: readonly Member[]): Promise<Buffer> {
  const writer: ZipWriter = new ZipWriter();
  for (const member of members) {
    if (member.directory === true) writer.addEmptyDirectory(member.name, { mode: member.mode });
    else writer.addBuffer(member.data ?? Buffer.from(member.target ?? ""), member.name, { mode: member.mode, compress: false });
  }
  writer.end();
  return collect(writer.outputStream as AsyncIterable<Buffer>);
}

/**
 * Encodes members as a newc cpio archive.
 *
 * @param members - Archive members.
 * @returns Cpio bytes.
 */
function encodeCpio(members: readonly Member[]): Buffer {
  return Buffer.concat([
    ...members.map((member: Member) : Buffer => newcEntry(member.name, member.data ?? Buffer.from(member.target ?? ""), member.mode)),
    newcTrailer(),
  ]);
}

/**
 * Encodes members in one archive format.
 *
 * @param label - Archive format.
 * @param members - Archive members.
 * @returns Archive bytes.
 */
async function encode(label: FormatLabel, members: readonly Member[]): Promise<Buffer> {
  if (label === "tar") return encodeTar(members);
  if (label === "zip") return encodeZip(members);
  return encodeCpio(members);
}

/**
 * Fixed ustar header fields for the mode fixture: offset and text.
 *
 * @returns The field table.
 */
function ustarFields(): readonly (readonly [number, string])[] {
  return [
    [108, "0000000\0"],
    [116, "0000000\0"],
    [124, "00000000001\0"],
    [136, "00000000000\0"],
    [148, " ".repeat(8)],
    [156, "0"],
    [257, "ustar\0"],
    [263, "00"],
  ];
}

/**
 * Builds one ustar member with a single-byte body.
 *
 * @param name - Member name.
 * @param mode - Member mode.
 * @returns Member bytes.
 */
function ustarMember(name: string, mode: number): Buffer {
  const header: Buffer = Buffer.alloc(512, 0);
  header.write(name, 0, "ascii");
  header.write(`${mode.toString(8).padStart(7, "0")}\0`, 100, "ascii");
  for (const [offset, text] of ustarFields()) header.write(text, offset, "ascii");
  const sum: number = header.reduce((total: number, byte: number) : number => total + byte, 0);
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return Buffer.concat([header, Buffer.from("x"), Buffer.alloc(511, 0)]);
}

/**
 * Builds a tar archive with one `file<index>` member per mode.
 *
 * @param modes - Member modes.
 * @returns Tar bytes.
 */
function tarModeArchive(modes: readonly number[]): Buffer {
  const members: Buffer[] = modes.map((mode: number, index: number) : Buffer => ustarMember(`file${index}`, mode));
  members.push(Buffer.alloc(1024, 0));
  return Buffer.concat(members);
}

/**
 * Formats one newc header field.
 *
 * @param value - Field value.
 * @returns Eight hexadecimal digits.
 */
function hex8(value: number): string {
  return value.toString(16).padStart(8, "0");
}

/**
 * Pads a newc record to a four-byte boundary.
 *
 * @param value - Current length.
 * @returns Padding bytes.
 */
function pad4(value: number): Buffer {
  return Buffer.alloc((4 - (value % 4)) % 4);
}

/**
 * Encodes one newc record.
 *
 * @param name - Member name.
 * @param fields - Header fields.
 * @param data - Member body.
 * @returns Record bytes.
 */
function newcRecord(name: string, fields: readonly number[], data: Buffer): Buffer {
  const nameBytes: Buffer = Buffer.from(`${name}\0`, "utf8");
  const header: Buffer = Buffer.from(`070701${fields.map((value: number) : string => hex8(value)).join("")}`, "ascii");
  return Buffer.concat([
    header,
    nameBytes,
    pad4(header.length + nameBytes.length),
    data,
    pad4(data.length),
  ]);
}

/**
 * Encodes one newc member.
 *
 * @param name - Member name.
 * @param data - Member body.
 * @param mode - Member mode.
 * @returns Record bytes.
 */
function newcEntry(name: string, data: Buffer, mode: number = 0o100644): Buffer {
  return newcRecord(name, [1, mode, 0, 0, 1, 0, data.length, 0, 0, 0, 0, name.length + 1, 0], data);
}

/**
 * Encodes the newc trailer.
 *
 * @returns Trailer bytes.
 */
function newcTrailer(): Buffer {
  return newcRecord("TRAILER!!!", [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, "TRAILER!!!".length + 1, 0], Buffer.alloc(0));
}

/**
 * Builds an ar member header.
 *
 * @param name - Member name.
 * @param size - Member size field.
 * @param fields - Optional header fields.
 * @returns Header text.
 */
function arHeader(name: string, size: string, fields: { mode?: string } = {}): string {
  return [
    `${name}/`.padEnd(16, " "),
    "0".padStart(12, " "),
    "0".padStart(6, " "),
    "0".padStart(6, " "),
    (fields.mode ?? "100644").padStart(8, " "),
    size.padStart(10, " "),
    "`\n",
  ].join("");
}

/**
 * Builds an ar archive with one member.
 *
 * @param name - Member name.
 * @param data - Member body.
 * @returns Archive bytes.
 */
function arArchive(name: string, data: Buffer): Buffer {
  const chunks: Buffer[] = [
    Buffer.from("!<arch>\n", "ascii"),
    Buffer.from(arHeader(name, String(data.length)), "ascii"),
    data,
  ];
  if (data.length % 2 === 1) chunks.push(Buffer.from("\n", "ascii"));
  return Buffer.concat(chunks);
}

/**
 * Gzips text.
 *
 * @param text - Plain text.
 * @returns Compressed bytes.
 */
async function gzipped(text: string): Promise<Buffer> {
  return promisify(gzip)(Buffer.from(text, "utf8"));
}

/**
 * Yields each text piece as a buffer.
 *
 * @param parts - Text pieces.
 * @returns The stream.
 */
async function* fromChunks(parts: readonly string[]): AsyncGenerator<Buffer> {
  for (const part of parts) yield Buffer.from(part);
}

/**
 * Yields one empty buffer, or fails first when asked.
 *
 * @param fail - Whether to fail.
 * @returns The stream.
 */
async function* failingStream(fail: boolean): AsyncGenerator<Buffer> {
  if (fail) throw new Error("stream failed");
  yield Buffer.alloc(0);
}

/**
 * Copies a buffer and overwrites one text field in it.
 *
 * @param base - Source bytes.
 * @param offset - Byte offset to overwrite.
 * @param value - Replacement text.
 * @returns The patched copy.
 */
function patched(base: Buffer, offset: number, value: string): Buffer {
  const copy: Buffer = Buffer.from(base);
  copy.write(value, offset, "ascii");
  return copy;
}

/**
 * Writes cpio bytes and asserts the list rejects the archive.
 *
 * @param root - Fixture root.
 * @param sb - Sandbox.
 * @param archive - Archive file name.
 * @param bytes - Archive bytes.
 */
async function expectCpioRejected(root: string, sb: Sandbox, archive: string, bytes: Buffer): Promise<void> {
  await writeFixture(root, archive, bytes);
  expectErr(await runGated(cpioTool, { mode: "list", archive }, sb), "archive");
}

const PREFLIGHT_CASES: readonly ArchiveCase[] = sharedCases(ALL_LABELS, "two", { paths: ["a", "b"] });
const MODE_CASES: readonly ArchiveCase[] = sharedCases(ALL_LABELS, "mode", { paths: ["setuid"] });
const DIRECTORY_MODE_CASES: readonly ArchiveCase[] = sharedCases(DIRECTORY_LABELS, "modes", { paths: ["src"] });

const FILE_LINK_CASES: readonly ArchiveCase[] = [
  ...sharedCases(DIRECTORY_LABELS, "file", { input: "x", member: "file" }),
  pair("ar", "file", { paths: ["source"] }),
];
const DIRECTORY_LINK_CASES: readonly ArchiveCase[] = sharedCases(DIRECTORY_LABELS, "dir", { paths: ["dir"] });
const EXTRACTION_CASES: readonly ArchiveCase[] = sharedCases(DIRECTORY_LABELS, "case", { input: "x", member: "dir/file" });

describe("final symlink output writes", () : void => {
  scenario("gates tee and writes the canonical target only when external is allowed", async (fixture: Fixture) : Promise<void> => {
    const link: string = path.join(fixture.root, "tee-link");
    await fs.symlink(fixture.outsideFile, link);
    const denied: GatedRun = await deniedUntouched(teeTool, { paths: ["tee-link"], content: "pwned" }, fixture);
    expect(resources(denied, "external_directory")).toContain(`${fixture.outside}/*`);
    const allowed: GatedRun = expectOk(await runGated(teeTool, { paths: ["tee-link"], content: "pwned" }, fixture.sb));
    await expectFile(fixture.outsideFile, "pwned");
    await expectLink(link);
    expect(resources(allowed, "fs_tee")).toContain(fixture.outsideFile);
  });
  each(ALL_LABELS, (label: FormatLabel) : string => `gates ${label} create through an external archive symlink`, async (label: FormatLabel, fixture: Fixture) : Promise<void> => {
    if (label === "ar") await fs.writeFile(path.join(fixture.root, "member.txt"), "x");
    await fs.symlink(fixture.outsideFile, path.join(fixture.root, "archive-link"));
    await deniedUntouched(FORMATS[label].createSpec, createInput(label, "archive-link"), fixture);
  });
  scenario("gates gzip and gunzip outputs through a symlink", async (fixture: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(fixture.root, "gzin"), "hello");
    await fs.writeFile(path.join(fixture.root, "packed.gz"), await gzipped("hello"));
    await fs.symlink(fixture.outsideFile, path.join(fixture.root, "gzin.gz"));
    await fs.symlink(fixture.outsideFile, path.join(fixture.root, "packed"));
    await deniedEach([[gzipTool, { paths: ["gzin"] }], [gunzipTool, { paths: ["packed.gz"] }]], fixture);
  });
  scenario("gates split, dd and pipe output through a symlink", async (fixture: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(fixture.root, "data"), "hello");
    for (const name of ["xaa", "dd-out", "pipe-out"]) await fs.symlink(fixture.outsideFile, path.join(fixture.root, name));
    await deniedUntouched(splitTool, { input: "data", prefix: "x", bytes: 10 }, fixture);
    expect(await pathExists(path.join(fixture.root, "xaa"))).toBe(true);
    await deniedEach([[ddTool, { input: "data", output: "dd-out" }], [pipeTool, { stages: [{ tool: "rev" }], input: "hello\n", output: "pipe-out" }]], fixture);
  });
  scenario("writes an allowed pipe output with append and rejects a directory sink", async ({ root, sb }: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(root, "out.txt"), "a");
    await expectOk(await runGated(pipeTool, { stages: [{ tool: "rev" }], input: "b\n", output: "out.txt", append: true }, sb));
    await expectFile(path.join(root, "out.txt"), "ab\n");
    expectErr(await runGated(teeTool, { paths: ["."], content: "x" }, sb), "not-file");
  });
  scenario("streams to an output and wraps a failing stream", async ({ root }: Fixture) : Promise<void> => {
    const target: string = path.join(root, "streamed");
    await writeOutput(target, fromChunks(["a", "b"]));
    await expectFile(target, "ab");
    await expect(writeOutput(path.join(root, "failed"), failingStream(true))).rejects.toMatchObject({ code: "io" });
  });
});

describe("follow-up hardening", () : void => {
  scenario("gates a cpio file source by its containing external directory", async (fixture: Fixture) : Promise<void> => {
    await deniedUntouched(cpioTool, { mode: "create", archive: "source.cpio", paths: [fixture.outsideFile], directory: fixture.outside }, fixture);
    await expectMissing(path.join(fixture.root, "source.cpio"));
  });
  scenario("preserves stable not-file codes for ar and dd directory outputs", async ({ root, sb }: Fixture) : Promise<void> => {
    await fs.mkdir(path.join(root, "archive-out/file"), { recursive: true });
    await writeFixture(root, "member.a", arArchive("file", Buffer.from("x")));
    expectErr(await runGated(arTool, { mode: "extract", archive: "member.a", directory: "archive-out" }, sb), "not-file");
    await fs.writeFile(path.join(root, "data"), "x");
    await fs.mkdir(path.join(root, "dd-out"));
    expectErr(await runGated(ddTool, { input: "data", output: "dd-out" }, sb), "not-file");
  });
  it("retries partial writes and rejects zero progress", async () : Promise<void> => {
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
  });
  scenario("surfaces an aborted signal as interrupted before writing", async ({ root, sb }: Fixture) : Promise<void> => {
    const controller: AbortController = new AbortController();
    controller.abort();
    await expectInterrupted(teeTool, { paths: ["aborted"], content: "x" }, sb, controller.signal);
    await expectMissing(path.join(root, "aborted"));
    await fs.writeFile(path.join(root, "input"), "x");
    await expectInterrupted(cpioTool, { mode: "create", archive: "aborted.cpio", paths: ["input"] }, sb, controller.signal);
    await expectMissing(path.join(root, "aborted.cpio"));
  });
  scenario("honors tar create directory and nested source member names", async ({ root, sb }: Fixture) : Promise<void> => {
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
      expect(await tarMembers(sb, archive, paths, directory)).toEqual(["dir/sub", "dir/sub/file"]);
    }
    await expectOk(await runGated(tarTool, { mode: "extract", archive: "base.tar", directory: "out" }, sb));
    await expectFile(path.join(root, "out/dir/sub/file"), "base");
  });
  scenario("falls back to safe tar member names for traversing and external sources", async (fixture: Fixture) : Promise<void> => {
    await fs.mkdir(path.join(fixture.root, "base"));
    await fs.mkdir(path.join(fixture.root, "outside"));
    await fs.writeFile(path.join(fixture.root, "outside/file"), "x");
    expect(await tarMembers(fixture.sb, "escape.tar", ["../outside/file"], "base")).toEqual(["file"]);
    expect(await tarMembers(fixture.sb, "external.tar", [fixture.outsideFile], undefined)).toEqual(["target.txt"]);
    const names: string[] = await tarMembers(fixture.sb, "self.tar", [fixture.root], ".") as string[];
    expect(names[0]).toBe(path.basename(fixture.root));
    expect(names).toContain(`${path.basename(fixture.root)}/outside/file`);
  });
  scenario("keeps tar exclusion and bounded traversal order", async ({ root, sb }: Fixture) : Promise<void> => {
    await fs.mkdir(path.join(root, "dir/skip"), { recursive: true });
    await fs.writeFile(path.join(root, "dir/a.txt"), "a");
    await fs.writeFile(path.join(root, "dir/skip/b.txt"), "b");
    await fs.writeFile(path.join(root, "dir/z.txt"), "z");
    await expectOk(await runGated(tarTool, { mode: "create", archive: "tree.tar", paths: ["dir"], exclude: ["skip"] }, sb));
    const output: string = (await runGated(tarTool, { mode: "list", archive: "tree.tar" }, sb)).result?.stdout.toString() ?? "";
    expect(output).toContain("dir/a.txt");
    expect(output).toContain("dir/z.txt");
    expect(output).not.toContain("skip");
  });
  scenario("refuses a directory member final symlink even when external is allowed", async ({ root, outside, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "dir.cpio", encodeCpio([{ name: "dir", mode: 0o040755, directory: true }]));
    await fs.mkdir(path.join(root, "out"));
    await linkDirectory(path.join(root, "out/dir"), outside);
    const run: GatedRun = expectErr(await runGated(cpioTool, { mode: "extract", archive: "dir.cpio", directory: "out" }, sb), "archive");
    expectNoRequest(run, "out/dir");
    await expectFile(path.join(outside, "target.txt"), "outside-original");
    await expectLink(path.join(root, "out/dir"));
  });
});

describe("final review hardening", () : void => {
  each(PREFLIGHT_CASES, (testCase: ArchiveCase) : string => `plans every ${testCase.label} extraction target before writing`, async (testCase: ArchiveCase, { root, sb }: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(root, "a"), "a");
    await fs.writeFile(path.join(root, "b"), "b");
    await expectOk(await runGated(testCase.createSpec, testCase.create, sb));
    const action: string = extractAction(testCase.label);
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
    await expectMissing(path.join(root, "out/a"));
    await expectMissing(path.join(root, "out/b"));
  });
  each(FILE_LINK_CASES, (testCase: ArchiveCase) : string => `refuses a ${testCase.label} file destination final symlink`, async (testCase: ArchiveCase, { root, outside, outsideFile, sb }: Fixture) : Promise<void> => {
    const member: string = testCase.label === "ar" ? "source" : "file";
    if (testCase.label === "ar") await fs.writeFile(path.join(root, member), "x");
    await expectOk(await runGated(testCase.createSpec, testCase.create, sb));
    await fs.mkdir(path.join(root, "out"));
    await fs.symlink(outsideFile, path.join(root, "out", member));
    expectNoRequest(expectErr(await runGated(testCase.extractSpec, testCase.extract, sb), "archive"), `out/${member}`);
    await expectFile(outsideFile, "outside-original");
    await expectLink(path.join(root, "out", member));
    expect(await fs.readdir(outside)).toEqual(["target.txt"]);
  });
  each(DIRECTORY_LINK_CASES, (testCase: ArchiveCase) : string => `refuses a ${testCase.label} directory destination final symlink`, async (testCase: ArchiveCase, { root, outside, sb }: Fixture) : Promise<void> => {
    await fs.mkdir(path.join(root, "dir"));
    await expectOk(await runGated(testCase.createSpec, testCase.create, sb));
    await fs.mkdir(path.join(root, "out"));
    await linkDirectory(path.join(root, "out/dir"), outside);
    expectErr(await runGated(testCase.extractSpec, testCase.extract, sb), "archive");
    await expectFile(path.join(outside, "target.txt"), "outside-original");
    await expectLink(path.join(root, "out/dir"));
  });
  scenario("refuses an archive symlink entry over an existing destination", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "symlink.cpio", encodeCpio([{ name: "link", mode: 0o120777, target: "target" }]));
    await fs.mkdir(path.join(root, "out"));
    await fs.writeFile(path.join(root, "out/link"), "keep");
    expectErr(await runGated(cpioTool, { mode: "extract", archive: "symlink.cpio", directory: "out" }, sb), "archive");
    await expectFile(path.join(root, "out/link"), "keep");
    await expectLink(path.join(root, "out/link"), false);
  });
  scenario("emits safe cpio names for nested and external sources", async (fixture: Fixture) : Promise<void> => {
    await fs.mkdir(path.join(fixture.root, "dir/sub"), { recursive: true });
    await fs.writeFile(path.join(fixture.root, "dir/sub/file"), "nested");
    expect(await cpioNames(fixture.sb, "nested.cpio", ["dir/sub"])).toBe("dir/sub\ndir/sub/file\n");
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "nested.cpio", directory: "out" }, fixture.sb));
    await expectFile(path.join(fixture.root, "out/dir/sub/file"), "nested");
    expect(await cpioNames(fixture.sb, "external.cpio", [fixture.outsideFile])).toBe("target.txt\n");
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "external.cpio", directory: "external-out" }, fixture.sb));
    await expectFile(path.join(fixture.root, "external-out/target.txt"), "outside-original");
    expect(await cpioNames(fixture.sb, "unsafe.cpio", [path.relative(fixture.root, fixture.outsideFile)])).toBe("target.txt\n");
  });
  it("validates cpio hex field boundaries", () : void => {
    expect(hexField(0)).toBe("00000000");
    expect(hexField(0xffffffff)).toBe("ffffffff");
    for (const value of [-1, 1.5, Number.NaN, 0x100000000]) {
      expect(() : string => hexField(value)).toThrowError(/out of range/);
    }
  });
  each(MODE_CASES, (testCase: ArchiveCase) : string => `strips setuid/setgid on ${testCase.label} extraction`, async (testCase: ArchiveCase, { root, sb }: Fixture) : Promise<void> => {
    const source: string = path.join(root, "setuid");
    await fs.writeFile(source, "#!/bin/sh\n");
    await fs.chmod(source, 0o6755);
    await expectMode(source, 0o6000, 0o7000);
    await createAndExtract(testCase, sb);
    await expectMode(path.join(root, "out/setuid"), 0, 0o7000);
    await expectFile(path.join(root, "out/setuid"), "#!/bin/sh\n");
  });
  scenario("aborts archive list collection, diff planning, and pipe stages", async ({ root, sb }: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(root, "a"), "a");
    await fs.writeFile(path.join(root, "b"), "b");
    await expectOk(await runGated(tarTool, { mode: "create", archive: "list.tar", paths: ["a", "b"] }, sb));
    await expectOk(await runGated(zipTool, { archive: "list.zip", paths: ["a", "b"] }, sb));
    const preAborted: AbortController = new AbortController();
    preAborted.abort();
    await expectInterrupted(tarTool, { mode: "list", archive: "list.tar" }, sb, preAborted.signal);
    let checks: number = 0;
    const midSignal: AbortSignal = {
      get aborted() : boolean {
        return checks++ >= 1;
      },
    } as AbortSignal;
    const midList: GatedRun = await runGated(tarTool, { mode: "list", archive: "list.tar" }, sb, undefined, { signal: midSignal });
    expect(midList.error).toMatchObject({ code: "interrupted" });
    await expectInterrupted(unzipTool, { archive: "list.zip", mode: "list" }, sb, preAborted.signal);
    await fs.mkdir(path.join(root, "left"));
    await fs.mkdir(path.join(root, "right"));
    await fs.writeFile(path.join(root, "left/f"), "x");
    await fs.writeFile(path.join(root, "right/f"), "x");
    await expectInterrupted(diffTool, { left: "left", right: "right", recursive: true }, sb, preAborted.signal);
    await expectInterrupted(pipeTool, { stages: [{ tool: "rev" }], input: "x\n", output: "pipe-out" }, sb, preAborted.signal);
    await expectMissing(path.join(root, "pipe-out"));
  });
  scenario("preserves empty pipe output for a non-Buffer stage result", async ({ root, sb }: Fixture) : Promise<void> => {
    const original: typeof teeTool.run = teeTool.run;
    teeTool.run = (async () : Promise<{ stdout: Buffer; exitCode: 0; }> => ({
      stdout: undefined as unknown as Buffer,
      exitCode: 0,
    })) as typeof teeTool.run;
    try {
      const run: GatedRun = expectOk(await runGated(pipeTool, { stages: [{ tool: "tee", args: { content: "x" } }], input: "y\n", output: "empty-out" }, sb));
      expect(run.result?.stdout.toString()).toBe("");
      await expectFile(path.join(root, "empty-out"), "");
    } finally {
      teeTool.run = original;
    }
  });
});

describe("final semantic hardening", () : void => {
  each(DIRECTORY_LABELS, (label: FormatLabel) : string => `rejects ${label} members beneath an archive-created symlink`, async (label: FormatLabel, { root, outside, sb }: Fixture) : Promise<void> => {
    const archive: string = archiveName(label, "symlink");
    await writeFixture(root, archive, encode(label, symlinkMembers("")));
    await fs.mkdir(path.join(root, "out"));
    await linkDirectory(path.join(root, "out/sub"), outside);
    expectErr(await runGated(FORMATS[label].extractSpec, extractInput(label, archive), sb), "archive");
    await expectMissing(path.join(root, "out/link"));
    await expectMissing(path.join(outside, "pwn"));
    await expectFile(path.join(outside, "target.txt"), "outside-original");
  });
  scenario("rejects a tar symlink ancestor after strip-components canonicalization", async ({ root, outside, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "strip.tar", encode("tar", symlinkMembers("prefix")));
    await fs.mkdir(path.join(root, "out"));
    await linkDirectory(path.join(root, "out/sub"), outside);
    expectErr(await runGated(tarTool, { mode: "extract", archive: "strip.tar", directory: "out", stripComponents: 1 }, sb), "archive");
    await expectMissing(path.join(root, "out/link"));
    await expectMissing(path.join(outside, "pwn"));
  });
  scenario("rejects canonical and duplicate archive symlink collisions", async ({ root, outside, sb }: Fixture) : Promise<void> => {
    await writeSymlinkFixture(root, "canonical.cpio", "a/./link", "a/link/file", "sub");
    await writeSymlinkFixture(root, "duplicate.cpio", "link", "link", "sub");
    await fs.mkdir(path.join(root, "out"));
    await linkDirectory(path.join(root, "out/sub"), outside);
    for (const archive of ["canonical.cpio", "duplicate.cpio"]) {
      expectErr(await runGated(cpioTool, { mode: "extract", archive, directory: "out" }, sb), "archive");
      await expectMissing(path.join(root, "out/link"));
    }
    await expectMissing(path.join(outside, "pwn"));
  });
  scenario("applies safe ZIP defaults when Unix mode bits are absent", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "dos.zip", encodeZip([
      { name: "dos.txt", mode: 0, data: Buffer.from("dos") },
      { name: "dosdir/", mode: 0, directory: true },
    ]));
    await expectOk(await runGated(unzipTool, { archive: "dos.zip", directory: "out" }, sb));
    await expectMode(path.join(root, "out/dos.txt"), 0o644);
    await expectMode(path.join(root, "out/dosdir"), 0o755);
    await expectFile(path.join(root, "out/dos.txt"), "dos");
  });
  each(DIRECTORY_MODE_CASES, (testCase: ArchiveCase) : string => `applies private and sticky directory modes on ${testCase.label} extraction`, async (testCase: ArchiveCase, { root, sb }: Fixture) : Promise<void> => {
    await fs.mkdir(path.join(root, "src/private"), { recursive: true });
    await fs.mkdir(path.join(root, "src/sticky"), { recursive: true });
    await fs.writeFile(path.join(root, "src/private/only-owner"), "x");
    await fs.writeFile(path.join(root, "src/sticky/shared"), "x");
    await fs.chmod(path.join(root, "src/private"), 0o700);
    await fs.chmod(path.join(root, "src/sticky"), 0o1777);
    await createAndExtract(testCase, sb);
    await expectMode(path.join(root, "out/src/private"), 0o700);
    await expectMode(path.join(root, "out/src/sticky"), 0o1755);
    await expectFile(path.join(root, "out/src/private/only-owner"), "x");
    await expectFile(path.join(root, "out/src/sticky/shared"), "x");
  });
  scenario("applies only the last duplicate directory mode", async ({ root, sb }: Fixture) : Promise<void> => {
    const aliases: readonly (readonly [string, string])[] = [
      ["duplicate-dir.cpio", "out"],
      ["alias-dir.cpio", "alias-out"],
    ];
    for (const [archive, directory] of aliases) {
      const alias: string = archive === "alias-dir.cpio" ? "./d" : "d";
      await writeFixture(root, archive, encodeCpio([{ name: "d", mode: 0o040300, directory: true }, { name: alias, mode: 0o040755, directory: true }]));
      await expectOk(await runGated(cpioTool, { mode: "extract", archive, directory }, sb));
      await expectMode(path.join(root, directory, "d"), 0o755);
    }
  });
  scenario("updates an existing unreadable directory mode", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "unreadable.cpio", encodeCpio([{ name: "d", mode: 0o040755, directory: true }]));
    await fs.mkdir(path.join(root, "out/d"), { recursive: true });
    await fs.chmod(path.join(root, "out/d"), 0o311);
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "unreadable.cpio", directory: "out" }, sb));
    await expectMode(path.join(root, "out/d"), 0o755);
  });
  scenario("never chmods a symlink target through the directory helper", async ({ root, outside }: Fixture) : Promise<void> => {
    const outsideDir: string = path.join(outside, "mode-target");
    await fs.mkdir(outsideDir);
    await fs.chmod(outsideDir, 0o700);
    await linkDirectory(path.join(root, "dir-link"), outsideDir);
    await expect(chmodDirectoryNoFollow(path.join(root, "dir-link"), 0o755)).rejects.toBeInstanceOf(Error);
    await expectMode(outsideDir, 0o700);
  });
  scenario("applies umask to archive file modes and preserves explicit 0000", async ({ root, sb }: Fixture) : Promise<void> => {
    expect(safeMode(0o666, 0o022)).toBe(0o644);
    expect(safeMode(0o777, 0o022)).toBe(0o755);
    expect(safeMode(0, 0o022)).toBe(0);
    expect(safeDirectoryMode(0o1777, 0o022)).toBe(0o1755);
    await writeFixture(root, "umask.cpio", encodeCpio([
      { name: "file666", mode: 0o100666, data: Buffer.from("x") },
      { name: "file777", mode: 0o100777, data: Buffer.from("x") },
      { name: "file000", mode: 0o100000, data: Buffer.from("x") },
    ]));
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "umask.cpio", directory: "cpio-out" }, sb));
    await expectModes(root, "cpio-out", [["file666", 0o644], ["file777", 0o755], ["file000", 0]]);
    await writeFixture(root, "umask.tar", tarModeArchive([0o666, 0o777, 0]));
    await expectOk(await runGated(tarTool, { mode: "extract", archive: "umask.tar", directory: "tar-out" }, sb));
    await expectModes(root, "tar-out", [["file0", 0o644], ["file1", 0o755], ["file2", 0]]);
  });
  scenario("applies archive modes through the open handle and keeps contents", async ({ root, sb }: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(root, "file"), "new");
    await fs.chmod(path.join(root, "file"), 0o666);
    await expectOk(await runGated(tarTool, { mode: "create", archive: "handle.tar", paths: ["file"] }, sb));
    await fs.mkdir(path.join(root, "out"));
    await fs.writeFile(path.join(root, "out/file"), "old");
    await fs.chmod(path.join(root, "out/file"), 0o600);
    await expectOk(await runGated(tarTool, { mode: "extract", archive: "handle.tar", directory: "out" }, sb));
    await expectFile(path.join(root, "out/file"), "new");
    await expectMode(path.join(root, "out/file"), 0o644);
    await fs.writeFile(path.join(root, "zfile"), "zip-new");
    await fs.chmod(path.join(root, "zfile"), 0o666);
    await expectOk(await runGated(zipTool, { archive: "handle.zip", paths: ["zfile"] }, sb));
    await fs.writeFile(path.join(root, "out/zfile"), "zip-old");
    await fs.chmod(path.join(root, "out/zfile"), 0o600);
    await expectOk(await runGated(unzipTool, { archive: "handle.zip", directory: "out", overwrite: true }, sb));
    await expectFile(path.join(root, "out/zfile"), "zip-new");
    await expectMode(path.join(root, "out/zfile"), 0o644);
  });
  scenario("reports directory handle chmod errors", async ({ root }: Fixture) : Promise<void> => {
    await expect(chmodDirectoryNoFollow(path.join(root, "missing"), 0o755)).rejects.toMatchObject({ code: "not-found" });
  });
  scenario("skips duplicate ZIP members with noOverwrite", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "duplicate.zip", encodeZip([
      { name: "dup.txt", mode: 0o100644, data: Buffer.from("first") },
      { name: "dup.txt", mode: 0o100644, data: Buffer.from("second") },
    ]));
    const run: GatedRun = expectOk(await runGated(unzipTool, { archive: "duplicate.zip", directory: "out", noOverwrite: true }, sb));
    await expectFile(path.join(root, "out/dup.txt"), "first");
    expect(run.result?.metadata?.members).toEqual(["dup.txt"]);
  });
});

describe("archive read permission", () : void => {
  scenario("gates tar list and extract on the resolved archive target", async ({ root, outside, sb }: Fixture) : Promise<void> => {
    await expectOk(await runGated(tarTool, { mode: "create", archive: "real.tar", input: "x", member: "file" }, sb));
    await linkExternalArchive(root, outside, "real.tar");
    expectExternalDenial(await gatedDenied(tarTool, { mode: "list", archive: "archive.tar" }, sb), outside);
    expectExternalDenial(await gatedDenied(tarTool, { mode: "extract", archive: "archive.tar", directory: "out" }, sb), outside);
    await expectMissing(path.join(root, "out/file"));
  });
  scenario("gates unzip list on the resolved archive target", async ({ root, outside, sb }: Fixture) : Promise<void> => {
    await expectOk(await runGated(zipTool, { archive: "real.zip", input: "x", member: "file" }, sb));
    await linkExternalArchive(root, outside, "real.zip");
    expectExternalDenial(await gatedDenied(unzipTool, { archive: "archive.zip", mode: "list" }, sb), outside);
  });
});

describe("archive extraction escapes", () : void => {
  each(EXTRACTION_CASES, (testCase: ArchiveCase) : string => `gates a ${testCase.label} extraction root symlink and a child symlink escape`, async (testCase: ArchiveCase, fixture: Fixture) : Promise<void> => {
    await expectOk(await runGated(testCase.createSpec, testCase.create, fixture.sb));
    await expectRootAndChildDenied(testCase, fixture);
  });
  scenario("rejects a child symlink that leaves the extraction root but stays in the sandbox", async ({ root, sb }: Fixture) : Promise<void> => {
    await expectOk(await runGated(cpioTool, { mode: "create", archive: "inside.cpio", input: "x", member: "dir/file" }, sb));
    await fs.mkdir(path.join(root, "inside-target"));
    await fs.mkdir(path.join(root, "out"));
    await linkDirectory(path.join(root, "out/dir"), path.join(root, "inside-target"));
    expectErr(await runGated(cpioTool, { mode: "extract", archive: "inside.cpio", directory: "out" }, sb), "archive");
    await expectMissing(path.join(root, "inside-target/file"));
  });
  scenario("gates an ar extraction root symlink and a child symlink escape", async (fixture: Fixture) : Promise<void> => {
    await writeFixture(fixture.root, "case.a", arArchive("dir/file", Buffer.from("x")));
    await expectRootAndChildDenied(pair("ar", "case", {}), fixture);
  });
  scenario("rejects absolute and traversing cpio symlink targets before writing beneath them", async ({ root, outside, sb }: Fixture) : Promise<void> => {
    const outsideTarget: string = path.join(outside, "pwn");
    await writeSymlinkFixture(root, "absolute.cpio", "link", "link/pwn", outsideTarget);
    await writeSymlinkFixture(root, "traverse.cpio", "link", "link/pwn", "../../pwn");
    await writeSymlinkFixture(root, "empty-link.cpio", "link", "link/pwn", "");
    expectErr(await runGated(cpioTool, { mode: "extract", archive: "empty-link.cpio", directory: "out" }, sb), "archive");
    await expectMissing(path.join(root, "out/link"));
    expectErr(await runGated(cpioTool, { mode: "extract", archive: "absolute.cpio", directory: "out" }, sb), "archive");
    await expectMissing(outsideTarget);
    expectErr(await runGated(cpioTool, { mode: "extract", archive: "traverse.cpio", directory: "out" }, sb), "archive");
    await expectMissing(path.join(outside, "pwn"));
  });
});

describe("symlink read permission", () : void => {
  scenario("gates grep on the resolved external file before reading", async (fixture: Fixture) : Promise<void> => {
    await fs.symlink(fixture.outsideFile, path.join(fixture.root, "secret"));
    const denied: GatedRun = await deniedUntouched(grepTool, { pattern: "outside", paths: ["secret"] }, fixture);
    expect(resources(denied, "external_directory")).toContain(`${fixture.outside}/*`);
    const allowed: GatedRun = expectOk(await runGated(grepTool, { pattern: "outside", paths: ["secret"] }, fixture.sb));
    expect(allowed.result?.stdout.toString()).toContain("outside-original");
    expect(resources(allowed, "fs_grep")).toContain(fixture.outsideFile);
  });
  scenario("gates diff on resolved file symlinks and recursive symlink children", async (fixture: Fixture) : Promise<void> => {
    const { root, outside, outsideFile, sb }: Fixture = fixture;
    await fs.writeFile(path.join(root, "local"), "local\n");
    await fs.symlink(outsideFile, path.join(root, "secret"));
    expectExternalDenial(await gatedDenied(diffTool, { left: "secret", right: "local" }, sb), outside);
    await fs.mkdir(path.join(root, "left"));
    await fs.mkdir(path.join(root, "right"));
    await fs.symlink(outsideFile, path.join(root, "left/secret"));
    await fs.writeFile(path.join(root, "right/secret"), "different\n");
    const recursive: GatedRun = await gatedDenied(diffTool, { left: "left", right: "right", recursive: true }, sb);
    expectExternalDenial(recursive, outside);
    await expectFile(outsideFile, "outside-original");
    await fs.writeFile(path.join(root, "target"), "same\n");
    await fs.rm(path.join(root, "left/secret"));
    await fs.symlink(path.join(root, "target"), path.join(root, "left/secret"));
    await fs.writeFile(path.join(root, "right/secret"), "same\n");
    const allowed: GatedRun = expectOk(await runGated(diffTool, { left: "left", right: "right", recursive: true }, sb));
    expect(allowed.result?.exitCode).toBe(0);
  });
});

describe("archive decoder hardening", () : void => {
  scenario("rejects an ar member size that would not advance the offset", async ({ root, sb }: Fixture) : Promise<void> => {
    const headers: readonly (readonly [string, string])[] = [
      ["negative.a", arHeader("a", "-60")],
      ["blank-size.a", arHeader("a", "")],
      ["bad-mode.a", arHeader("a", "0", { mode: "99999999" })],
    ];
    for (const [archive, header] of headers) {
      await writeFixture(root, archive, Buffer.from(["!<arch>\n", header].join(""), "ascii"));
      expectErr(await runGated(arTool, { mode: "list", archive }, sb), "archive");
    }
  }, 2_000);

  scenario("reads a GNU-compatible hexadecimal newc fixture and rejects invalid fields", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "gnu.cpio", GNU_HEX_CPIO);
    const list: GatedRun = await runGated(cpioTool, { mode: "list", archive: "gnu.cpio" }, sb);
    expect(list.result?.stdout.toString()).toBe("hello.txt\n");
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "gnu.cpio", directory: "out" }, sb));
    await expectFile(path.join(root, "out/hello.txt"), "hi\n");
    await expectCpioRejected(root, sb, "bad-field.cpio", patched(GNU_HEX_CPIO, 14, "zzzzzzzz"));
    const patches: readonly (readonly [string, number, string])[] = [
      ["bad-mode.cpio", 14, "00000001"],
      ["zero-mode.cpio", 14, "00000000"],
      ["bad-size.cpio", 6 + 6 * 8, "ffffffff"],
      ["bad-name-size.cpio", 6 + 11 * 8, "00000000"],
    ];
    for (const [name, offset, value] of patches) await expectCpioRejected(root, sb, name, patched(GNU_HEX_CPIO, offset, value));
    await expectCpioRejected(root, sb, "unpadded.cpio", newcEntry("file", Buffer.from("abc")).subarray(0, -1));
    await expectCpioRejected(root, sb, "trailing-junk.cpio", Buffer.concat([Buffer.from(GNU_HEX_CPIO), Buffer.from("x")]));
    const zeroed: Buffer = patched(Buffer.alloc(110, 0x30), 0, "070701");
    await expectCpioRejected(root, sb, "empty-bad-name.cpio", zeroed);
    await expectCpioRejected(root, sb, "empty-hex-name.cpio", patched(zeroed, 6 + 11 * 8, "ffffffff"));
  });
  scenario("reads static legacy-octal old-padding newc archives, including an empty archive", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "legacy.cpio", LEGACY_OCTAL_CPIO);
    const list: GatedRun = await runGated(cpioTool, { mode: "list", archive: "legacy.cpio" }, sb);
    expect(list.error).toBeUndefined();
    expect(list.result?.stdout.toString()).toBe("legacy.txt\n");
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "legacy.cpio", directory: "out" }, sb));
    await expectFile(path.join(root, "out/legacy.txt"), "old\n");
    await writeFixture(root, "empty-legacy.cpio", LEGACY_EMPTY_CPIO);
    const empty: GatedRun = await runGated(cpioTool, { mode: "list", archive: "empty-legacy.cpio" }, sb);
    expect(empty.error).toBeUndefined();
    expect(empty.result?.stdout.toString()).toBe("\n");
    expect(empty.result?.metadata).toMatchObject({ members: 0 });
  });
  scenario("maps a directory member creation failure to an archive error", async ({ root, sb }: Fixture) : Promise<void> => {
    await writeFixture(root, "dir.cpio", encodeCpio([{ name: "dir", mode: 0o040755, directory: true }]));
    await fs.mkdir(path.join(root, "out"));
    await fs.writeFile(path.join(root, "out/dir"), "blocker");
    expectErr(await runGated(cpioTool, { mode: "extract", archive: "dir.cpio", directory: "out" }, sb), "exists");
  });
  scenario("round-trips a member larger than 16 MiB through hexadecimal newc fields", async ({ root, sb }: Fixture) : Promise<void> => {
    const size: number = 16 * 1024 * 1024 + 1;
    const data: Buffer = Buffer.alloc(size, 0x61);
    data[0] = 0x53;
    data[size - 1] = 0x45;
    await fs.writeFile(path.join(root, "big"), data);
    await expectOk(await runGated(cpioTool, { mode: "create", archive: "big.cpio", paths: ["big"] }, sb));
    const header: Buffer = (await fs.readFile(path.join(root, "big.cpio"))).subarray(0, 110);
    expect(header.subarray(6 + 6 * 8, 6 + 7 * 8).toString("ascii")).toBe(size.toString(16).padStart(8, "0"));
    await expectOk(await runGated(cpioTool, { mode: "extract", archive: "big.cpio", directory: "out" }, sb));
    const roundTrip: Buffer = await fs.readFile(path.join(root, "out/big"));
    expect(roundTrip.length).toBe(size);
    expect(roundTrip[0]).toBe(0x53);
    expect(roundTrip[size - 1]).toBe(0x45);
  }, 30_000);

  scenario("rejects alphabetic and numeric suffix overflow before writing any chunk", async ({ root, sb }: Fixture) : Promise<void> => {
    await fs.writeFile(path.join(root, "data"), "x".repeat(677));
    expectErr(await runGated(splitTool, { input: "data", prefix: "s", bytes: 1, suffixLength: 2 }, sb), "invalid");
    expect((await fs.readdir(root)).filter((name: string) : boolean => name.startsWith("s"))).toEqual([]);
    await fs.writeFile(path.join(root, "small"), "x".repeat(11));
    expectErr(await runGated(splitTool, { input: "small", prefix: "n", bytes: 1, suffixLength: 1, numeric: true }, sb), "invalid");
    expect((await fs.readdir(root)).filter((name: string) : boolean => name.startsWith("n"))).toEqual([]);
    const numeric: GatedRun = expectOk(await runGated(splitTool, { input: "small", prefix: "m", bytes: 2, suffixLength: 1, numeric: true }, sb));
    expect(numeric.result?.metadata?.chunks).toBe(6);
    const names: string[] = (await fs.readdir(root)).filter((name: string) : boolean => name.startsWith("m")).sort();
    expect(names).toHaveLength(6);
    expect(names[0]).toBe("m0");
    expect(names).toContain("m5");
  }, 30_000);
});

// GNU cpio 2.15 `cpio -o --format=newc` output for hello.txt ("hi\n").
const GNU_HEX_CPIO: Buffer = Buffer.from(
  "303730373031303031333946324130303030383141343030303030334538303030303033453830303030303030313030303030303030303030303030303330303030303030303030303030303341303030303030303030303030303030303030303030303041303030303030303068656c6c6f2e7478740068690a003037303730313030303030303030303030303030303030303030303030303030303030303030303030303030303130303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030423030303030303030545241494c455221212100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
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
