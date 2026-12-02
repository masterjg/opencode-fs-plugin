import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { base64Tool } from "../../src/tools/base64.js";
import { fileTool } from "../../src/tools/file.js";
import { odTool } from "../../src/tools/od.js";
import { stringsTool } from "../../src/tools/strings.js";
import { defineToolCases, toolCase } from "../cases.js";
import { makeSandbox } from "../helpers.js";

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return makeSandbox("fs-batch1-binary-");
}

/**
 * Writes the file-identification fixtures.
 *
 * @param root - Sandbox root.
 */
async function seedFormats(root: string): Promise<void> {
  await fs.writeFile(path.join(root, "empty"), "");
  await fs.writeFile(path.join(root, "ascii"), "hello\n");
  await fs.writeFile(path.join(root, "utf8"), "héllo\n");
  await fs.writeFile(path.join(root, "png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]));
  await fs.writeFile(path.join(root, "elf"), Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2]));
  await fs.writeFile(path.join(root, "gzip"), Buffer.from([0x1f, 0x8b, 8]));
  await fs.writeFile(path.join(root, "data"), Buffer.from([0, 1, 2, 0xff]));
  await fs.writeFile(path.join(root, "invalid"), Buffer.from([0xff, 0xfe]));
  const tar: Buffer = Buffer.alloc(300);
  tar.write("ustar", 257, "latin1");
  await fs.writeFile(path.join(root, "tar"), tar);
}

const FORMATS: readonly string[] = ["empty", "ascii", "utf8", "png", "elf", "gzip", "data", "invalid", "tar"];

defineToolCases("file identification", setup, [
  toolCase("detects common formats and text", fileTool, { paths: FORMATS }, {
    before: async ({ root }) : Promise<void> => seedFormats(root),
    check: (result) : void => {
      const text: string = result.result.stdout.toString();
      expect(text).toContain("empty: empty");
      expect(text).toContain("ascii: ASCII text");
      expect(text).toContain("utf8: UTF-8 Unicode text");
      expect(text).toContain("png: PNG image data");
      expect(text).toContain("elf: ELF executable");
      expect(text).toContain("gzip: gzip compressed data");
      expect(text).toContain("data: data");
      expect(text).toContain("invalid: data");
      expect(text).toContain("tar: POSIX tar archive");
    },
  }),
  toolCase("prints MIME types", fileTool, { paths: ["png"], mime: true }, {
    before: async ({ root }) : Promise<void> => seedFormats(root),
    stdoutEquals: "png: image/png\n",
  }),
  toolCase("rejects a missing path", fileTool, { paths: ["missing"] }, "not-found"),
  toolCase("rejects a directory", fileTool, { paths: ["."] }, "not-file"),
]);

defineToolCases("base64 encode and decode", setup, [
  toolCase("encodes without wrapping", base64Tool, { wrap: 0 }, { stdin: "hello", stdoutEquals: "aGVsbG8=\n" }),
  toolCase("wraps encoded output", base64Tool, { wrap: 4 }, { stdin: "hello", stdoutEquals: "aGVs\nbG8=\n" }),
  toolCase("decodes", base64Tool, { decode: true }, { stdin: "aGVsbG8=\n", stdoutEquals: "hello" }),
  toolCase("ignores garbage while decoding", base64Tool, { decode: true, ignoreGarbage: true }, { stdin: "aG Vs!bG8=", stdoutEquals: "hello" }),
  toolCase("decodes binary", base64Tool, { decode: true }, {
    stdin: Buffer.from([0, 1, 255]).toString("base64"),
    check: (result) : void => {
      expect([...result.result.stdout]).toEqual([0, 1, 255]);
    },
  }),
  toolCase("rejects non-base64 characters", base64Tool, { decode: true }, { stdin: "!!!!", error: "invalid" }),
  toolCase("rejects a truncated length", base64Tool, { decode: true }, { stdin: "a", error: "invalid" }),
]);

defineToolCases("od and strings", setup, [
  toolCase("dumps hex with offsets", odTool, { paths: ["data"], width: 4 }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "data"), "hello\n");
    },
    check: (result) : void => {
      const text: string = result.result.stdout.toString();
      expect(text).toMatch(/00000000: 6865 6c6c\s+hell/);
      expect(text).toContain("00000004: 6f0a");
    },
  }),
  toolCase("slices the dump", odTool, { paths: ["data"], offset: 1, length: 2 }, {
    before: async ({ root }) : Promise<void> => {
      await fs.writeFile(path.join(root, "data"), "hello\n");
    },
    stdoutContains: "656c",
  }),
  toolCase("filters printable runs", stringsTool, {}, { stdin: "abc\0hello world\0xy", stdoutEquals: "hello world\n" }),
  toolCase("honors the minimum run length", stringsTool, { minLength: 2 }, { stdin: "abc\0hello\0", stdoutEquals: "abc\nhello\n" }),
]);
