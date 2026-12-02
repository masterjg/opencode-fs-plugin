import { describe } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { pipeTool } from "../../src/tools/pipe.js";
import { tarTool } from "../../src/tools/tar.js";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import { defineToolCases, toolCase, type CaseContext, type ToolCase } from "../cases.js";
import { makeSandbox, runSpec } from "../helpers.js";

/**
 * Creates a sandbox with the archive fixture file.
 *
 * @returns The case context.
 */
async function setup(): Promise<CaseContext> {
  const { root, sb }: CaseContext = await makeSandbox("fs-archive-parity-");
  await fs.writeFile(path.join(root, "data.txt"), "streamed\n");
  return { root, sb };
}

describe("archive stream input", () : void => {
  const TAR_STREAM: object = { mode: "create", archive: "stream.tar", input: "hello", member: "hello.txt" };
  const ZIP_STREAM: object = { archive: "stream.zip", input: "hello", member: "hello.txt" };
  const TAR_PIPE: object = { stages: [{ tool: "cat", args: { paths: ["data.txt"] } }, { tool: "tar", args: { mode: "create", archive: "pipe.tar", member: "data.txt" } }] };
  const ZIP_PIPE: object = { stages: [{ tool: "cat", args: { paths: ["data.txt"] } }, { tool: "zip", args: { archive: "pipe.zip", member: "data.txt" } }] };

  const textCases: readonly ToolCase[] = [
    toolCase("creates a tar archive from input text", tarTool, TAR_STREAM),
    toolCase("lists the tar archive created from input text", tarTool, { mode: "list", archive: "stream.tar" }, { before: async (context: CaseContext) : Promise<void> => { await runSpec(tarTool, TAR_STREAM, context.sb); }, stdoutContains: "hello.txt" }),
    toolCase("lists the zip archive created from input text", unzipTool, { archive: "stream.zip", mode: "list" }, { before: async (context: CaseContext) : Promise<void> => { await runSpec(zipTool, ZIP_STREAM, context.sb); }, stdoutContains: "hello.txt" }),
    toolCase("tar rejects create without input text", tarTool, { mode: "create", archive: "bad.tar" }, "invalid"),
    toolCase("zip rejects create without input text", zipTool, { archive: "bad.zip" }, "invalid"),
    toolCase("tar rejects an empty member name", tarTool, { mode: "create", archive: "bad.tar", input: "x", member: "" }, "invalid"),
    toolCase("zip rejects an empty member name", zipTool, { archive: "bad.zip", input: "x", member: "" }, "invalid"),
    toolCase("zip defaults to a single member", zipTool, { archive: "default.zip", input: "x" }, { metadata: { members: 1 } }),
    toolCase("tar defaults a verbose member name to stdin", tarTool, { mode: "create", archive: "default.tgz", input: "x", verbose: true }, { stdoutContains: "stdin" }),
    toolCase("creates a zip archive from input text", zipTool, ZIP_STREAM),
  ];
  const pipeCases: readonly ToolCase[] = [
    toolCase("lists the piped tar archive", tarTool, { mode: "list", archive: "pipe.tar" }, { before: async (context: CaseContext) : Promise<void> => { await runSpec(pipeTool, TAR_PIPE, context.sb); }, stdoutContains: "data.txt" }),
    toolCase("pipes cat into tar", pipeTool, TAR_PIPE),
    toolCase("lists the piped zip archive", unzipTool, { archive: "pipe.zip", mode: "list" }, { before: async (context: CaseContext) : Promise<void> => { await runSpec(pipeTool, ZIP_PIPE, context.sb); }, stdoutContains: "data.txt", file: { path: "data.txt", content: "streamed\n" } }),
    toolCase("pipes cat into zip", pipeTool, ZIP_PIPE),
  ];

  defineToolCases("creates tar and zip archives from text input", setup, textCases);
  defineToolCases("feeds tar and zip from a pipe", setup, pipeCases);
});
