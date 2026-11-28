/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { catTool } from "../../src/tools/cat.js";
import { cutTool } from "../../src/tools/cut.js";
import { diffTool } from "../../src/tools/diff.js";
import { findTool } from "../../src/tools/find.js";
import { grepTool } from "../../src/tools/grep.js";
import { lnTool } from "../../src/tools/ln.js";
import { sortTool } from "../../src/tools/sort.js";
import { tailTool } from "../../src/tools/tail.js";
import { trTool } from "../../src/tools/tr.js";
import { uniqTool } from "../../src/tools/uniq.js";
import { makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  for (const root of (roots.splice(0) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

describe("remaining option branches", () : void => {
  it("covers cat delete marker and cut file paths", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "cut"), "a:b:c");
    const cat: RunSpecResult<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> = await runSpec(
                                                                                                                                                                                                                    catTool,
                                                                                                                                                                                                                    { showNonPrinting: true },
                                                                                                                                                                                                                    sb,
                                                                                                                                                                                                                    { stdin: new (class { async *[Symbol.asyncIterator](): AsyncGenerator<Buffer<ArrayBuffer>, void, unknown> { yield Buffer.from([127, 10]); } })() },
                                                                                                                                                                                                                  );
    expect(cat.result.stdout.toString()).toContain("^?");
    const cut: RunSpecResult<{ paths?: string[]; outputDelimiter?: string; fields?: string; characters?: string; bytes?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> = await runSpec(
                                                                                                                                                                                                                 cutTool,
                                                                                                                                                                                                                 {
                                                                                                                                                                                                                   paths: ["cut"],
                                                                                                                                                                                                                   fields: "2",
                                                                                                                                                                                                                   delimiter: ":",
                                                                                                                                                                                                                 },
                                                                                                                                                                                                                 sb,
                                                                                                                                                                                                               );
    expect(cut.result.stdout.toString()).toBe("b\n");
  });

  it("covers diff file-versus-directory and directory recursion", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "dir"));
    await fs.writeFile(path.join(root, "file"), "x");
    const mixed: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
                                                                                                                                                                                                         diffTool,
                                                                                                                                                                                                         {
                                                                                                                                                                                                           left: "dir",
                                                                                                                                                                                                           right: "file",
                                                                                                                                                                                                           recursive: true,
                                                                                                                                                                                                         },
                                                                                                                                                                                                         sb,
                                                                                                                                                                                                       );
    expect(mixed.result.stdout.toString()).toContain("directory");
    await fs.mkdir(path.join(root, "dir/sub"));
    await fs.writeFile(path.join(root, "dir/sub/a"), "a");
    await fs.mkdir(path.join(root, "dir2"));
    await fs.mkdir(path.join(root, "dir2/sub"));
    await fs.writeFile(path.join(root, "dir2/sub/a"), "b");
    const recursive: RunSpecResult<{ recursive?: boolean; unified?: number; brief?: boolean; ignoreWhitespace?: boolean; ignoreCase?: boolean; exclude?: string[]; left: string; right: string; }> = await runSpec(
                                                                                                                                                                                                             diffTool,
                                                                                                                                                                                                             {
                                                                                                                                                                                                               left: "dir",
                                                                                                                                                                                                               right: "dir2",
                                                                                                                                                                                                               recursive: true,
                                                                                                                                                                                                             },
                                                                                                                                                                                                             sb,
                                                                                                                                                                                                           );
    expect(recursive.result.exitCode).toBe(1);
  });

  it("covers find with a file root", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "x");
    const result: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                findTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                { paths: ["a"], type: "f" },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              );
    expect(result.result.stdout.toString()).toContain("a");
  });

  it("covers grep missing stdin and no-match outcomes", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(runSpec(
                   grepTool,
                   { pattern: "x" },
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
    const noMatch: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               { pattern: "zzz" },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               { stdin: new (class { async *[Symbol.asyncIterator](): AsyncGenerator<Buffer<ArrayBuffer>, void, unknown> { yield Buffer.from("a\n"); } })() },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             );
    expect(noMatch.result.exitCode).toBe(1);
  });

  it("covers ln verbose and sort/uniq/tail no-input errors", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    const ln: RunSpecResult<{ noDereference?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; symbolic?: boolean; relative?: boolean; destination: string; }> = await runSpec(
                                                                                                                                                                                                          lnTool,
                                                                                                                                                                                                          {
                                                                                                                                                                                                            sources: ["a"],
                                                                                                                                                                                                            destination: "b",
                                                                                                                                                                                                            symbolic: true,
                                                                                                                                                                                                            verbose: true,
                                                                                                                                                                                                          },
                                                                                                                                                                                                          sb,
                                                                                                                                                                                                        );
    expect(ln.result.stdout.toString()).toContain("created");
    await expect(runSpec(
                   sortTool,
                   {},
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
    await expect(runSpec(
                   uniqTool,
                   {},
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
    await expect(runSpec(
                   tailTool,
                   {},
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
  });

  it("covers tr backslash escapes and invalid ranges", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> = await runSpec(
                                                                                                                                                         trTool,
                                                                                                                                                         { set1: "\\\\", set2: "x" },
                                                                                                                                                         sb,
                                                                                                                                                         { stdin: new (class { async *[Symbol.asyncIterator](): AsyncGenerator<Buffer<ArrayBuffer>, void, unknown> { yield Buffer.from("a\\b\n"); } })() },
                                                                                                                                                       );
    expect(result.result.stdout.toString()).toContain("axb");
    await expect(runSpec(
                   trTool,
                   { set1: "a-", set2: "x" },
                   sb,
                   { stdin: new (class { async *[Symbol.asyncIterator](): AsyncGenerator<Buffer<ArrayBuffer>, void, unknown> { yield Buffer.from("a"); } })() }),
                 ).resolves.toBeTruthy();
  });
});
