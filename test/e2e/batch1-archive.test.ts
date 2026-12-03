import { expect } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { arTool } from "../../src/tools/ar.js";
import { cpioTool } from "../../src/tools/cpio.js";
import { type CaseContext, defineToolCases, toolCase } from "../cases.js";
import { makeSandbox, runSpec } from "../helpers.js";

/** Seeds a tree with a nested file and a symlink, then archives it. @returns Nothing. */
async function treeArchive({ root, sb }: CaseContext): Promise<void> {
  const base = path.join(root, "tree");
  await fs.mkdir(path.join(base, "sub"), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(base, "a"), "a\n"),
    fs.writeFile(path.join(base, "sub/b"), "b\n"),
    fs.symlink("a", path.join(base, "link")),
  ]);
  const request = { paths: ["tree"], archive: "tree.cpio", mode: "create" };
  await runSpec(cpioTool, request, sb);
}

defineToolCases("archive tools", () : Promise<CaseContext> => makeSandbox("fs-batch1-archive-"), [
  toolCase("cpio creates, lists and extracts trees: create", cpioTool, { archive: "tree.cpio", mode: "create", paths: ["tree"], verbose: true }, { before: treeArchive, stdoutContains: "tree/a" }),
  toolCase("cpio creates, lists and extracts trees: list", cpioTool, { archive: "tree.cpio", mode: "list" }, { before: treeArchive, stdoutContains: "tree/sub/b" }),
  toolCase("cpio creates, lists and extracts trees: extract", cpioTool, { archive: "tree.cpio", mode: "extract", directory: "out" }, {
    before: treeArchive,
    file: { path: "out/tree/a", content: "a\n" },
    check: async (result, { root }) : Promise<void> => {
      expect(result.result.metadata.extracted).toBeGreaterThan(0);
      expect((await fs.lstat(path.join(root, "out/tree/link"))).isSymbolicLink()).toBe(true);
    },
  }),
  toolCase("cpio creates, lists and extracts trees: filtered list", cpioTool, { archive: "tree.cpio", mode: "list", members: ["tree/a"] }, { before: treeArchive, stdoutEquals: "tree/a\n" }),
  toolCase("cpio accepts stream input and rejects unsafe or corrupt archives: create from input", cpioTool, { archive: "stream.cpio", mode: "create", input: "hello", member: "hello.txt", verbose: true }, { stdoutContains: "hello.txt" }),
  toolCase("cpio accepts stream input and rejects unsafe or corrupt archives: list stream", cpioTool, { archive: "stream.cpio", mode: "list" }, { before: async ({ sb }) : Promise<void> => { await runSpec(cpioTool, { archive: "stream.cpio", mode: "create", input: "hello", member: "hello.txt" }, sb); }, stdoutEquals: "hello.txt\n" }),
  toolCase("cpio accepts stream input and rejects unsafe or corrupt archives: missing source", cpioTool, { archive: "bad.cpio", mode: "create" }, "invalid"),
  toolCase("cpio accepts stream input and rejects unsafe or corrupt archives: unsafe member", cpioTool, { archive: "bad.cpio", mode: "create", input: "x", member: "../evil" }, "archive"),
  toolCase("ar creates, lists and extracts members: create", arTool, { archive: "lib.a", mode: "create", paths: ["a.txt", "b.txt"] }, { before: memberArchive, metadata: { members: ["a.txt", "b.txt"] } }),
  toolCase("ar creates, lists and extracts members: list", arTool, { archive: "lib.a", mode: "list" }, { before: memberArchive, stdoutEquals: "a.txt\nb.txt\n" }),
  toolCase("ar creates, lists and extracts members: extract", arTool, { archive: "lib.a", mode: "extract", directory: "out" }, { before: memberArchive, metadata: { extracted: 2 }, file: { path: "out/a.txt", content: "alpha\n" } }),
  toolCase("ar creates, lists and extracts members: filtered list", arTool, { archive: "lib.a", mode: "list", members: ["b.txt"] }, { before: memberArchive, stdoutEquals: "b.txt\n" }),
  toolCase("ar creates, lists and extracts members: filtered extract", arTool, { archive: "lib.a", mode: "extract", directory: "one", members: ["a.txt"] }, { before: memberArchive, metadata: { extracted: 1 } }),
  toolCase("ar rejects long names, directories and corrupt archives: long name", arTool, { archive: "bad.a", mode: "create", paths: ["this-name-is-way-too-long-for-ar.txt"] }, { before: ({ root }) => fs.writeFile(path.join(root, "this-name-is-way-too-long-for-ar.txt"), "x"), error: "invalid" }),
  toolCase("ar rejects long names, directories and corrupt archives: directory", arTool, { archive: "bad.a", mode: "create", paths: ["dir"] }, { before: async ({ root }) : Promise<void> => { await fs.mkdir(path.join(root, "dir")); }, error: "not-file" }),
  toolCase("ar rejects long names, directories and corrupt archives: missing paths", arTool, { archive: "bad.a", mode: "create" }, "invalid"),
  toolCase("ar rejects long names, directories and corrupt archives: plain text", arTool, { archive: "plain", mode: "list" }, { before: ({ root }) => fs.writeFile(path.join(root, "plain"), "not an ar"), error: "archive" }),
  toolCase("ar rejects long names, directories and corrupt archives: corrupt header", arTool, { archive: "corrupt", mode: "list" }, { before: ({ root }) => fs.writeFile(path.join(root, "corrupt"), `!<arch>\n${"x".repeat(60)}`), error: "archive" }),
]);

/**
 * Seeds two ar members and archives them.
 *
 * @param context - Fixture context.
 * @returns Nothing.
 */
async function memberArchive(context: CaseContext): Promise<void> {
  await Promise.all([fs.writeFile(path.join(context.root, "a.txt"), "alpha\n"), fs.writeFile(path.join(context.root, "b.txt"), "beta\n")]);
  await runSpec(arTool, { mode: "create", archive: "lib.a", paths: ["a.txt", "b.txt"] }, context.sb);
}
