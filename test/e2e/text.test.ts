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
import { grepTool } from "../../src/tools/grep.js";
import { headTool } from "../../src/tools/head.js";
import { pipeTool } from "../../src/tools/pipe.js";
import { sedTool } from "../../src/tools/sed.js";
import { sortTool } from "../../src/tools/sort.js";
import { tailTool } from "../../src/tools/tail.js";
import { teeTool } from "../../src/tools/tee.js";
import { trTool } from "../../src/tools/tr.js";
import { uniqTool } from "../../src/tools/uniq.js";
import { wcTool } from "../../src/tools/wc.js";
import { bufferStream, makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  for (const root of (((roots.splice(0) as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  roots.push(root);
  return { root, sb: await Sandbox.create(root) };
}

describe("cat, head, tail, wc and tee", () : void => {
  it("concatenates files and stdin with numbering", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "one\n\nthree\n");
    const plain: RunSpecResult<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> = await runSpec(
                                                                                                                                                                                                                      catTool,
                                                                                                                                                                                                                      { paths: ["a"] },
                                                                                                                                                                                                                      sb,
                                                                                                                                                                                                                    );
    expect(plain.result.stdout.toString()).toBe("one\n\nthree\n");
    const numbered: RunSpecResult<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> = await runSpec(
                                                                                                                                                                                                                         catTool,
                                                                                                                                                                                                                         { paths: ["a"], number: true, squeezeBlank: true, showEnds: true },
                                                                                                                                                                                                                         sb,
                                                                                                                                                                                                                       );
    expect(numbered.result.stdout.toString()).toContain("1  one$");
    expect(numbered.result.stdout.toString()).not.toContain("\n\n");
    const stdin: RunSpecResult<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> = await runSpec(
                                                                                                                                                                                                                      catTool,
                                                                                                                                                                                                                      { numberNonBlank: true },
                                                                                                                                                                                                                      sb,
                                                                                                                                                                                                                      { stdin: bufferStream("a\n\nb") },
                                                                                                                                                                                                                    );
    expect(stdin.result.stdout.toString()).toContain("2  b");
    const squeezed: RunSpecResult<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> = await runSpec(
                                                                                                                                                                                                                         catTool,
                                                                                                                                                                                                                         { squeezeBlank: true },
                                                                                                                                                                                                                         sb,
                                                                                                                                                                                                                         { stdin: bufferStream("a\n\n\nb\n") },
                                                                                                                                                                                                                       );
    expect(squeezed.result.stdout.toString()).toBe("a\n\nb\n");
  });

it("takes heads and tails by lines and bytes", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "1\n2\n3\n4\n5\n");
    const head: RunSpecResult<{ paths?: string[]; verbose?: boolean; bytes?: number; skip?: number; lines?: number; quiet?: boolean; }> = await runSpec(
                                                                                                                                                  headTool,
                                                                                                                                                  { paths: ["a"], lines: 2 },
                                                                                                                                                  sb,
                                                                                                                                                );
    expect(head.result.stdout.toString()).toBe("1\n2\n");
    const headBytes: RunSpecResult<{ paths?: string[]; verbose?: boolean; bytes?: number; skip?: number; lines?: number; quiet?: boolean; }> = await runSpec(
                                                                                                                                                       headTool,
                                                                                                                                                       { paths: ["a"], bytes: 3 },
                                                                                                                                                       sb,
                                                                                                                                                     );
    expect(headBytes.result.stdout.toString()).toBe("1\n2");
    const tail: RunSpecResult<{ timeoutMs?: number; paths?: string[]; verbose?: boolean; maxBytes?: number; follow?: boolean; bytes?: number; lines?: number; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }> = await runSpec(
                                                                                                                                                                                                                                      tailTool,
                                                                                                                                                                                                                                      { paths: ["a"], lines: 2 },
                                                                                                                                                                                                                                      sb,
                                                                                                                                                                                                                                    );
    expect(tail.result.stdout.toString()).toBe("4\n5\n");
    const tailFrom: RunSpecResult<{ timeoutMs?: number; paths?: string[]; verbose?: boolean; maxBytes?: number; follow?: boolean; bytes?: number; lines?: number; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }> = await runSpec(
                                                                                                                                                                                                                                          tailTool,
                                                                                                                                                                                                                                          { paths: ["a"], lines: 3, fromStart: true },
                                                                                                                                                                                                                                          sb,
                                                                                                                                                                                                                                        );
    expect(tailFrom.result.stdout.toString()).toBe("3\n4\n5\n");
    const tailBytes: RunSpecResult<{ timeoutMs?: number; paths?: string[]; verbose?: boolean; maxBytes?: number; follow?: boolean; bytes?: number; lines?: number; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }> = await runSpec(
                                                                                                                                                                                                                                           tailTool,
                                                                                                                                                                                                                                           { paths: ["a"], bytes: 2 },
                                                                                                                                                                                                                                           sb,
                                                                                                                                                                                                                                         );
    expect(tailBytes.result.stdout.toString()).toBe("5\n");
    const multiple: RunSpecResult<{ paths?: string[]; verbose?: boolean; bytes?: number; skip?: number; lines?: number; quiet?: boolean; }> = await runSpec(
                                                                                                                                                      headTool,
                                                                                                                                                      { paths: ["a", "a"], lines: 1, verbose: true },
                                                                                                                                                      sb,
                                                                                                                                                    );
    expect(multiple.result.stdout.toString()).toContain("==> a <==");
    const stdin: RunSpecResult<{ timeoutMs?: number; paths?: string[]; verbose?: boolean; maxBytes?: number; follow?: boolean; bytes?: number; lines?: number; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }> = await runSpec(
                                                                                                                                                                                                                                       tailTool,
                                                                                                                                                                                                                                       { lines: 2 },
                                                                                                                                                                                                                                       sb,
                                                                                                                                                                                                                                       { stdin: bufferStream("1\n2\n3") },
                                                                                                                                                                                                                                     );
    expect(stdin.result.stdout.toString()).toBe("2\n3");
  });

  it("counts lines, words, bytes, chars and max line length", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "one two\nthree\n");
    const counts: RunSpecResult<{ paths?: string[]; bytes?: boolean; chars?: boolean; lines?: boolean; words?: boolean; maxLineLength?: boolean; }> = await runSpec(
                                                                                                                                                              wcTool,
                                                                                                                                                              { paths: ["a"] },
                                                                                                                                                              sb,
                                                                                                                                                            );
    expect(counts.result.stdout.toString()).toContain("2");
    const selected: RunSpecResult<{ paths?: string[]; bytes?: boolean; chars?: boolean; lines?: boolean; words?: boolean; maxLineLength?: boolean; }> = await runSpec(
                                                                                                                                                                wcTool,
                                                                                                                                                                { paths: ["a"], lines: true, chars: true, maxLineLength: true },
                                                                                                                                                                sb,
                                                                                                                                                              );
    expect(selected.result.stdout.toString()).toContain("a");
    const total: RunSpecResult<{ paths?: string[]; bytes?: boolean; chars?: boolean; lines?: boolean; words?: boolean; maxLineLength?: boolean; }> = await runSpec(
                                                                                                                                                             wcTool,
                                                                                                                                                             { paths: ["a", "a"], lines: true },
                                                                                                                                                             sb,
                                                                                                                                                           );
    expect(total.result.stdout.toString()).toContain("total");
    const stdin: RunSpecResult<{ paths?: string[]; bytes?: boolean; chars?: boolean; lines?: boolean; words?: boolean; maxLineLength?: boolean; }> = await runSpec(
                                                                                                                                                             wcTool,
                                                                                                                                                             { words: true },
                                                                                                                                                             sb,
                                                                                                                                                             { stdin: bufferStream("a b") },
                                                                                                                                                           );
    expect(stdin.result.stdout.toString().trim()).toBe("2");
  });

  it("tees stdin to files and stdout", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ paths?: string[]; path?: string; append?: boolean; content?: string; }> = await runSpec(
                                                                                                                    teeTool,
                                                                                                                    { paths: ["a", "b"], content: "hello" },
                                                                                                                    sb,
                                                                                                                  );
    expect(result.result.stdout.toString()).toBe("hello");
    expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("hello");
    await runSpec(
            teeTool,
            { paths: ["a"], append: true, content: "!" },
            sb,
          );
    expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("hello!");
    await expect(runSpec(
                   teeTool,
                   { paths: [] },
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("sort, uniq, cut and tr", () : void => {
  it("sorts numerically, uniquely and by field", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const data: AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> = bufferStream("10 b\n2 a\n2 a\n");
    const numeric: RunSpecResult<{ reverse?: boolean; keys?: string[]; numeric?: boolean; paths?: string[]; ignoreCase?: boolean; separator?: string; zeroTerminated?: boolean; generalNumeric?: boolean; humanNumeric?: boolean; version?: boolean; unique?: boolean; dictionary?: boolean; ignoreNonPrinting?: boolean; ignoreLeadingBlanks?: boolean; stable?: boolean; check?: boolean; checkQuiet?: boolean; field?: number; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                               sortTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                               { numeric: true, unique: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                               sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                               { stdin: data },
                                                                                                                                                                                                                                                                                                                                                                                                                                             );
    expect(numeric.result.stdout.toString()).toBe("2 a\n10 b\n");
    const reverse: RunSpecResult<{ reverse?: boolean; keys?: string[]; numeric?: boolean; paths?: string[]; ignoreCase?: boolean; separator?: string; zeroTerminated?: boolean; generalNumeric?: boolean; humanNumeric?: boolean; version?: boolean; unique?: boolean; dictionary?: boolean; ignoreNonPrinting?: boolean; ignoreLeadingBlanks?: boolean; stable?: boolean; check?: boolean; checkQuiet?: boolean; field?: number; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                               sortTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                               { reverse: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                               sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                               { stdin: bufferStream("a\nb\n") },
                                                                                                                                                                                                                                                                                                                                                                                                                                             );
    expect(reverse.result.stdout.toString()).toBe("b\na\n");
    const field: RunSpecResult<{ reverse?: boolean; keys?: string[]; numeric?: boolean; paths?: string[]; ignoreCase?: boolean; separator?: string; zeroTerminated?: boolean; generalNumeric?: boolean; humanNumeric?: boolean; version?: boolean; unique?: boolean; dictionary?: boolean; ignoreNonPrinting?: boolean; ignoreLeadingBlanks?: boolean; stable?: boolean; check?: boolean; checkQuiet?: boolean; field?: number; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                             sortTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                             { field: 2, separator: " ", ignoreCase: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                             sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                             {
      stdin: bufferStream("x B\ny a\n"),
    },
                                                                                                                                                                                                                                                                                                                                                                                                                                           );
    expect(field.result.stdout.toString()).toBe("y a\nx B\n");
  });

  it("filters adjacent duplicates and reports counts", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ paths?: string[]; count?: boolean; ignoreCase?: boolean; repeated?: boolean; uniqueOnly?: boolean; skipFields?: number; skipChars?: number; }> = await runSpec(
                                                                                                                                                                                           uniqTool,
                                                                                                                                                                                           { count: true },
                                                                                                                                                                                           sb,
                                                                                                                                                                                           { stdin: bufferStream("a\na\nb\n") },
                                                                                                                                                                                         );
    expect(result.result.stdout.toString()).toContain("2 a");
    const repeated: RunSpecResult<{ paths?: string[]; count?: boolean; ignoreCase?: boolean; repeated?: boolean; uniqueOnly?: boolean; skipFields?: number; skipChars?: number; }> = await runSpec(
                                                                                                                                                                                             uniqTool,
                                                                                                                                                                                             { repeated: true },
                                                                                                                                                                                             sb,
                                                                                                                                                                                             { stdin: bufferStream("a\na\nb\n") },
                                                                                                                                                                                           );
    expect(repeated.result.stdout.toString()).toBe("a\n");
    const unique: RunSpecResult<{ paths?: string[]; count?: boolean; ignoreCase?: boolean; repeated?: boolean; uniqueOnly?: boolean; skipFields?: number; skipChars?: number; }> = await runSpec(
                                                                                                                                                                                           uniqTool,
                                                                                                                                                                                           { uniqueOnly: true, ignoreCase: true },
                                                                                                                                                                                           sb,
                                                                                                                                                                                           {
      stdin: bufferStream("a\nA\nb\n"),
    },
                                                                                                                                                                                         );
    expect(unique.result.stdout.toString()).toBe("b\n");
    const skipped: RunSpecResult<{ paths?: string[]; count?: boolean; ignoreCase?: boolean; repeated?: boolean; uniqueOnly?: boolean; skipFields?: number; skipChars?: number; }> = await runSpec(
                                                                                                                                                                                            uniqTool,
                                                                                                                                                                                            { skipFields: 1, skipChars: 0 },
                                                                                                                                                                                            sb,
                                                                                                                                                                                            {
      stdin: bufferStream("x a\ny a\n"),
    },
                                                                                                                                                                                          );
    expect(skipped.result.stdout.toString()).toBe("x a\n");
  });

  it("cuts fields, characters and bytes", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const fields: RunSpecResult<{ paths?: string[]; outputDelimiter?: string; fields?: string; characters?: string; bytes?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> = await runSpec(
                                                                                                                                                                                                                    cutTool,
                                                                                                                                                                                                                    { fields: "1,3", delimiter: ":" },
                                                                                                                                                                                                                    sb,
                                                                                                                                                                                                                    {
      stdin: bufferStream("a:b:c:d\n"),
    },
                                                                                                                                                                                                                  );
    expect(fields.result.stdout.toString()).toBe("a:c\n");
    const complement: RunSpecResult<{ paths?: string[]; outputDelimiter?: string; fields?: string; characters?: string; bytes?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> = await runSpec(
                                                                                                                                                                                                                        cutTool,
                                                                                                                                                                                                                        { fields: "2", delimiter: ":", complement: true },
                                                                                                                                                                                                                        sb,
                                                                                                                                                                                                                        {
      stdin: bufferStream("a:b:c\n"),
    },
                                                                                                                                                                                                                      );
    expect(complement.result.stdout.toString()).toBe("a:c\n");
    const chars: RunSpecResult<{ paths?: string[]; outputDelimiter?: string; fields?: string; characters?: string; bytes?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> = await runSpec(
                                                                                                                                                                                                                   cutTool,
                                                                                                                                                                                                                   { characters: "1-2" },
                                                                                                                                                                                                                   sb,
                                                                                                                                                                                                                   { stdin: bufferStream("abcd\n") },
                                                                                                                                                                                                                 );
    expect(chars.result.stdout.toString()).toBe("ab\n");
    const bytes: RunSpecResult<{ paths?: string[]; outputDelimiter?: string; fields?: string; characters?: string; bytes?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> = await runSpec(
                                                                                                                                                                                                                   cutTool,
                                                                                                                                                                                                                   { bytes: "2" },
                                                                                                                                                                                                                   sb,
                                                                                                                                                                                                                   { stdin: bufferStream("abc\n") },
                                                                                                                                                                                                                 );
    expect(bytes.result.stdout.toString()).toBe("b\n");
    const onlyDelimited: RunSpecResult<{ paths?: string[]; outputDelimiter?: string; fields?: string; characters?: string; bytes?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> = await runSpec(
                                                                                                                                                                                                                           cutTool,
                                                                                                                                                                                                                           { fields: "1", delimiter: ":", onlyDelimited: true },
                                                                                                                                                                                                                           sb,
                                                                                                                                                                                                                           {
      stdin: bufferStream("plain\na:b\n"),
    },
                                                                                                                                                                                                                         );
    expect(onlyDelimited.result.stdout.toString()).toBe("plain\na\n");
    await expect(runSpec(
                   cutTool,
                   {},
                   sb,
                   { stdin: bufferStream("x") }),
                 ).rejects.toMatchObject({ code: "invalid" });
  });

  it("translates, deletes and squeezes characters", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const translate: RunSpecResult<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> = await runSpec(
                                                                                                                                                            trTool,
                                                                                                                                                            { set1: "a-z", set2: "A-Z" },
                                                                                                                                                            sb,
                                                                                                                                                            { stdin: bufferStream("abc\n") },
                                                                                                                                                          );
    expect(translate.result.stdout.toString()).toBe("ABC\n");
    const remove: RunSpecResult<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> = await runSpec(
                                                                                                                                                         trTool,
                                                                                                                                                         { set1: "0-9", delete: true },
                                                                                                                                                         sb,
                                                                                                                                                         { stdin: bufferStream("a1b2\n") },
                                                                                                                                                       );
    expect(remove.result.stdout.toString()).toBe("ab\n");
    const squeeze: RunSpecResult<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> = await runSpec(
                                                                                                                                                          trTool,
                                                                                                                                                          { set1: "a", squeeze: true },
                                                                                                                                                          sb,
                                                                                                                                                          { stdin: bufferStream("aaab\n") },
                                                                                                                                                        );
    expect(squeeze.result.stdout.toString()).toBe("ab\n");
    const complement: RunSpecResult<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> = await runSpec(
                                                                                                                                                             trTool,
                                                                                                                                                             { set1: "a-z", complement: true, delete: true },
                                                                                                                                                             sb,
                                                                                                                                                             {
      stdin: bufferStream("a1b!\n"),
    },
                                                                                                                                                           );
    expect(complement.result.stdout.toString()).toBe("ab\n");
    const classes: RunSpecResult<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> = await runSpec(
                                                                                                                                                          trTool,
                                                                                                                                                          { set1: "[:digit:]", set2: "x" },
                                                                                                                                                          sb,
                                                                                                                                                          { stdin: bufferStream("a1b2\n") },
                                                                                                                                                        );
    expect(classes.result.stdout.toString()).toBe("axbx\n");
    await expect(runSpec(
                   trTool,
                   { set1: "\\" },
                   sb,
                   { stdin: bufferStream("x") }),
                 ).rejects.toMatchObject({
      code: "invalid",
    });
  });
});

describe("sed and grep", () : void => {
  it("substitutes in streams and in place", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const stream: RunSpecResult<{ paths?: string[]; path?: string; quiet?: boolean; script?: string; expression?: string; expressions?: string[]; inPlace?: boolean; extendedRegexp?: boolean; }> = await runSpec(
                                                                                                                                                                                                            sedTool,
                                                                                                                                                                                                            { script: "s/foo/bar/g" },
                                                                                                                                                                                                            sb,
                                                                                                                                                                                                            { stdin: bufferStream("foo foo\n") },
                                                                                                                                                                                                          );
    expect(stream.result.stdout.toString()).toBe("bar bar\n");
    await fs.writeFile(path.join(root, "a"), "foo\n");
    await runSpec(
            sedTool,
            { script: "s/foo/bar/", paths: ["a"], inPlace: true },
            sb,
          );
    expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("bar\n");
    const expression: RunSpecResult<{ paths?: string[]; path?: string; quiet?: boolean; script?: string; expression?: string; expressions?: string[]; inPlace?: boolean; extendedRegexp?: boolean; }> = await runSpec(
                                                                                                                                                                                                                sedTool,
                                                                                                                                                                                                                { script: "s/a/b/", expressions: ["s/b/c/"] },
                                                                                                                                                                                                                sb,
                                                                                                                                                                                                                {
      stdin: bufferStream("a\n"),
    },
                                                                                                                                                                                                              );
    expect(expression.result.stdout.toString()).toBe("c\n");
    await expect(runSpec(
                   sedTool,
                   { script: "d" },
                   sb,
                   { stdin: bufferStream("x") }),
                 ).rejects.toMatchObject({
      code: "unsupported",
    });
    await expect(runSpec(
                   sedTool,
                   { script: "s/a/b/", inPlace: true },
                   sb),
                 ).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("greps files and stdin with common flags", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "one\nError two\nthree\n");
    await fs.writeFile(path.join(root, "b"), "error\n");
    const simple: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              { pattern: "Error", paths: ["a"] },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            );
    expect(simple.result.stdout.toString()).toContain("Error two");
    const ignoreCase: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  { pattern: "error", paths: ["a", "b"], ignoreCase: true, lineNumbers: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                );
    expect(ignoreCase.result.stdout.toString()).toContain("a:2");
    const invert: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              { pattern: "Error", paths: ["a"], invert: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            );
    expect(invert.result.stdout.toString()).toContain("one");
    const count: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             { pattern: "e", paths: ["a"], count: true, ignoreCase: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           );
    expect(count.result.stdout.toString()).toContain("3");
    const files: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             { pattern: "error", paths: ["a", "b"], filesWithMatches: true, ignoreCase: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           );
    expect(files.result.stdout.toString()).toContain("b");
    const without: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               { pattern: "zzz", paths: ["a", "b"], filesWithoutMatch: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             );
    expect(without.result.stdout.toString()).toContain("a");
    const only: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            { pattern: "Error", paths: ["a"], onlyMatching: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          );
    expect(only.result.stdout.toString()).toContain("Error");
    const word: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            { pattern: "one", paths: ["a"], word: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          );
    expect(word.result.stdout.toString()).toContain("one");
    const line: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            { pattern: "one", paths: ["a"], line: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          );
    expect(line.result.stdout.toString()).toContain("one");
    const fixed: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             { pattern: "Error t", paths: ["a"], fixed: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           );
    expect(fixed.result.stdout.toString()).toContain("Error two");
    const context: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               { pattern: "Error", paths: ["a"], context: 1 },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             );
    expect(context.result.stdout.toString()).toContain("one");
    const recursive: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 { pattern: "error", paths: ["."], recursive: true, ignoreCase: true },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               );
    expect(recursive.result.stdout.toString()).toContain("b");
    const stdin: RunSpecResult<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> = await runSpec(
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             grepTool,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             { pattern: "x" },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             sb,
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             { stdin: bufferStream("x\ny\n") },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           );
    expect(stdin.result.stdout.toString()).toBe("x\n");
    await expect(runSpec(
                   grepTool,
                   { pattern: "[", paths: ["a"] },
                   sb),
                 ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("pipe", () : void => {
  it("composes stages and writes output", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "log"), "b\na\nb\nERROR\n");
    const result: RunSpecResult<{ input?: string; output?: string; append?: boolean; stages: { args?: { [x: string]: unknown; }; tool: string; }[]; }> = await runSpec(
      pipeTool,
      {
        stages: [
          { tool: "cat", args: { paths: ["log"] } },
          { tool: "grep", args: { pattern: "ERROR", invert: true } },
          { tool: "sort", args: { unique: true } },
        ],
        output: "out",
      },
      sb,
    );
    expect(result.result.stdout.toString()).toBe("a\nb\n");
    expect(await fs.readFile(path.join(root, "out"), "utf8")).toBe("a\nb\n");
    expect(result.result.metadata).toMatchObject({ output: "out" });
  });

  it("rejects unknown, non-pipeable and empty stages", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    await expect(runSpec(
                   pipeTool,
                   { stages: [{ tool: "nope" }] },
                   sb),
                 ).rejects.toMatchObject({
      code: "unsupported",
    });
    await expect(runSpec(
                   pipeTool,
                   { stages: [{ tool: "cp" }] },
                   sb),
                 ).rejects.toMatchObject({
      code: "unsupported",
    });
    await expect(runSpec(
                   pipeTool,
                   { stages: [{ tool: "grep", args: { pattern: "x" } }] },
                   sb),
                 ).rejects.toMatchObject({
      code: "invalid",
    });
  });
});
