/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { chmodTool } from "../../src/tools/chmod.ts";
import { duTool } from "../../src/tools/du.ts";
import { findTool } from "../../src/tools/find.ts";
import { grepTool } from "../../src/tools/grep.ts";
import { lsTool } from "../../src/tools/ls.ts";
import { makeRoot, runSpec } from "../helpers.js";
import { Sandbox } from "../../src/core/sandbox.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  for (const root of (roots.splice(0) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<{ root: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-concurrency-");
  roots.push(root);
  await fs.mkdir(path.join(root, "g1"));
  await fs.writeFile(path.join(root, "g1/a.log"), "hit a\n");
  await fs.writeFile(path.join(root, "g1/b.log"), "hit b\n");
  await fs.writeFile(path.join(root, "g1/c.log"), "miss\n");
  await fs.mkdir(path.join(root, "tree/sub"), { recursive: true });
  await fs.writeFile(path.join(root, "tree/one.txt"), "1");
  await fs.writeFile(path.join(root, "tree/sub/two.txt"), "2");
  await fs.mkdir(path.join(root, "modes/rec"), { recursive: true });
  await fs.writeFile(path.join(root, "modes/rec/file"), "x");
  return { root, sb: await Sandbox.create(root) };
}

describe("parallel traversal", () : void => {
  it("keeps explicit grep order under concurrency", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
      grepTool,
      {
        pattern: "hit",
        paths: ["g1/b.log", "g1/a.log"],
        withFilename: true,
      },
      sb,
      { concurrency: 4 },
    );
    expect(result.result.stdout.toString()).toBe("g1/b.log:hit b\ng1/a.log:hit a\n");
  });

  it("recursive grep, find and du complete with concurrency", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const grep: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
      grepTool,
      {
        pattern: "hit",
        paths: ["g1"],
        recursive: true,
      },
      sb,
      { concurrency: 4 },
    );
    expect(grep.result.metadata.matched).toBe(true);

    const find: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              findTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              { paths: ["tree"], type: "f" },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              { concurrency: 4 },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            );
    expect(find.result.stdout.toString()).toContain("one.txt");
    expect(find.result.stdout.toString()).toContain("two.txt");

    const du: RunSpecResult<{ paths?: string[]; follow?: boolean; human?: boolean; all?: boolean; summarize?: boolean; total?: boolean; maxDepth?: number; oneFileSystem?: boolean; }> = await runSpec(
                                                                                                                                                                                                 duTool,
                                                                                                                                                                                                 { paths: ["tree"], summarize: true },
                                                                                                                                                                                                 sb,
                                                                                                                                                                                                 { concurrency: 4 },
                                                                                                                                                                                               );
    expect(du.result.metadata.total).toBeGreaterThan(0);

    await runSpec(
      chmodTool,
      {
        paths: ["modes"],
        mode: "700",
        recursive: true,
      },
      sb,
      { concurrency: 4 },
    );
    expect((await fs.stat(path.join(root, "modes/rec/file"))).mode & 0o777).toBe(0o700);
    expect((await fs.stat(path.join(root, "modes/rec"))).mode & 0o777).toBe(0o700);
  });

  it("lists and formats entries with bounded parallelism", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      {
        paths: ["g1", "tree"],
        long: true,
        numericIds: true,
      },
      sb,
      { concurrency: 2 },
    );
    const text: string = result.result.stdout.toString();
    expect(text).toContain("a.log");
    expect(text).toContain("sub");
  });
});
