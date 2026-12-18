import * as fs from "node:fs/promises";
import * as path from "node:path";
import { bufferStream, pathExists, runSpec } from "../helpers.js";
import { gunzipTool, gzipTool } from "../../src/tools/gzip.js";
import { magic0, magic0x01, magic0x02014b50, magic0x04034b50, magic0x05, magic0x06, magic0x06054b50, magic0x4b, magic0x50, magic1, magic10, magic12, magic16, magic2, magic20, magic22, magic30, magic4, magic46, magic6, magic8 } from "../magic-numbers.js";
import { seed, seedCreate } from "./archive-common.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import type { CaseContext } from "../cases.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { expect } from "vitest";

/**
 * Writes numeric fields at fixed offsets.
 *
 * @param size - Buffer size.
 * @param fields - Value, offset, and width triples.
 * @returns The patched buffer.
 */
export const fieldBuffer = function fieldBuffer(size: number, fields: readonly (readonly [number, number, number])[]): Buffer {
  const buffer: Buffer = Buffer.alloc(size, magic0);
  for (const [value, offset, width] of fields) {
    if (width === magic4) {buffer.writeUInt32LE(value, offset);}
    else {buffer.writeUInt16LE(value, offset);}
  }
  return buffer;
};

/**
 * Builds a zip with an empty member name.
 *
 * @returns The archive bytes.
 */
export const emptyNameZip = function emptyNameZip(): Buffer {
  return Buffer.concat([
    fieldBuffer(magic30, [[magic0x04034b50, magic0, magic4], [magic20, magic4, magic2]]),
    fieldBuffer(magic46, [[magic0x02014b50, magic0, magic4], [magic20, magic4, magic2], [magic20, magic6, magic2]]),
    fieldBuffer(magic22, [[magic0x06054b50, magic0, magic4], [magic1, magic8, magic2], [magic1, magic10, magic2], [magic46, magic12, magic4], [magic30, magic16, magic4]]),
  ]);
};

/**
 * Finds the central directory offset.
 *
 * @param buffer - Zip bytes.
 * @returns The offset.
 */
export const endOfCentralDirectory = function endOfCentralDirectory(buffer: DeepReadonly<Buffer>): number {
  return buffer.lastIndexOf(Buffer.from([magic0x50, magic0x4b, magic0x05, magic0x06]));
};

/**
 * Copies a buffer and writes one byte.
 *
 * @param buffer - Source bytes.
 * @param offset - Byte offset.
 * @param value - Replacement value.
 * @returns The patched copy.
 */
export const patched = function patched(buffer: DeepReadonly<Buffer>, offset: number, value: number): Buffer {
  const copy: Buffer = Buffer.from(buffer);
  copy[offset] = value;
  return copy;
};

/**
 * Creates a zip and returns its bytes.
 *
 * @param root - Sandbox root.
 * @param sb - Sandbox.
 * @param archive - Archive name.
 * @returns Archive bytes.
 */
export const zipBytes = async function zipBytes(root: string, sb: DeepReadonly<CaseContext["sb"]>, archive: string): Promise<Buffer> {
  await seedCreate(root, sb, { "a": "a" }, { input: { archive, paths: ["a"] }, spec: zipTool });
  return await fs.readFile(path.join(root, archive));
};

/**
 * Verifies overwrite flags on unzip.
 *
 * @param context - Fixture context.
 */
export const zipOverwrite = async function zipOverwrite({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await seedCreate(root, sb, { "a": "a" }, { input: { archive: "a.zip", paths: ["a"] }, spec: zipTool });
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  await fs.writeFile(path.join(root, "out/a"), "old");
  await expect(runSpec(unzipTool, { archive: "a.zip", directory: "out" }, sb)).rejects.toMatchObject({ code: "exists" });
  await runSpec(unzipTool, { archive: "a.zip", directory: "out", overwrite: true }, sb);
  expect(await fs.readFile(path.join(root, "out/a"), "utf8")).toBe("a");
  await runSpec(unzipTool, { archive: "a.zip", directory: "out", noOverwrite: true }, sb);
};

/**
 * Extracts a zip with an empty member name.
 *
 * @param context - Fixture context.
 */
export const zipEmpty = async function zipEmpty({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await fs.writeFile(path.join(root, "empty.zip"), emptyNameZip());
  const result = await runSpec(unzipTool, { archive: "empty.zip", directory: "out" }, sb);
  expect(result.result.metadata.members).toEqual([]);
  expect(await pathExists(path.join(root, "out"))).toBe(true);
};

/**
 * Extracts a zip with a corrupt central directory.
 *
 * @param context - Fixture context.
 */
export const zipCorrupt = async function zipCorrupt({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  const good: Buffer = await zipBytes(root, sb, "good.zip");
  await fs.writeFile(path.join(root, "corrupt.zip"), patched(good, good.readUInt32LE(endOfCentralDirectory(good) + magic16), magic0));
  await expect(runSpec(unzipTool, { archive: "corrupt.zip", mode: "list" }, sb)).rejects.toMatchObject({ code: "io" });
};

/**
 * Extracts an encrypted zip.
 *
 * @param context - Fixture context.
 */
export const zipEncrypted = async function zipEncrypted({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  const plain: Buffer = await zipBytes(root, sb, "plain.zip");
  const flags: number = plain.readUInt32LE(endOfCentralDirectory(plain) + magic16) + magic8;
  const encrypted: Buffer = patched(patched(plain, magic6, magic0x01), flags, magic0x01);
  await fs.writeFile(path.join(root, "encrypted.zip"), encrypted);
  await expect(runSpec(unzipTool, { archive: "encrypted.zip", directory: "out" }, sb)).rejects.toMatchObject({ code: "io" });
};

/**
 * Round-trips gzip and gunzip inputs.
 *
 * @param context - Fixture context.
 */
export const gzipRoundTrip = async function gzipRoundTrip({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await seed(root, { "a": "hello" });
  await runSpec(gzipTool, { paths: ["a"] }, sb);
  expect(await pathExists(path.join(root, "a"))).toBe(false);
  expect(await pathExists(path.join(root, "a.gz"))).toBe(true);
  await runSpec(gunzipTool, { paths: ["a.gz"] }, sb);
  expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("hello");
  expect(await pathExists(path.join(root, "a.gz"))).toBe(false);
  await seed(root, { "b": "hello" });
  await runSpec(gzipTool, { paths: ["b"] }, sb);
  const fileStdout = await runSpec(gunzipTool, { paths: ["b.gz"], stdout: true }, sb);
  expect(fileStdout.result.stdout.toString()).toBe("hello");
  await fs.rm(path.join(root, "b.gz"));
  const compressed = await runSpec(gzipTool, { stdout: true }, sb, { stdin: bufferStream("hello") });
  expect(compressed.result.stdout.length).toBeGreaterThan(magic0);
  const decompressed = await runSpec(gunzipTool, { stdout: true }, sb, { stdin: bufferStream(compressed.result.stdout) });
  expect(decompressed.result.stdout.toString()).toBe("hello");
};

/**
 * Round-trips a kept gzip input and rejects invalid reuse.
 *
 * @param context - Fixture context.
 */
export const gzipKeep = async function gzipKeep({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  await seedCreate(root, sb, { "a": "hello" }, { input: { keep: true, paths: ["a"] }, spec: gzipTool });
  expect(await pathExists(path.join(root, "a"))).toBe(true);
  await expect(runSpec(gzipTool, { paths: ["a"] }, sb)).rejects.toMatchObject({ code: "exists" });
  await runSpec(gzipTool, { force: true, paths: ["a"], stdout: true }, sb);
  await expect(runSpec(gunzipTool, { paths: ["a"] }, sb)).rejects.toMatchObject({ code: "invalid" });
};
