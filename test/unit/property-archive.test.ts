import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as fc from "fast-check";
import { unzipTool, zipTool } from "../../src/tools/zip.js";
import { makeSandbox, runSpec } from "../helpers.js";

describe("ZIP roundtrip property", () : void => {
  it("preserves arbitrary file contents", async () : Promise<void> => {
    await fc.assert(fc.asyncProperty(
      fc.array(fc.record({ name: fc.integer({ min: 0, max: 1000 }), body: fc.string({ maxLength: 500 }) }), { minLength: 1, maxLength: 3 }),
      async (files: readonly { readonly name: number; readonly body: string }[]) : Promise<void> => {
        const { root, sb } = await makeSandbox("fs-prop-zip-");
        const unique = files.filter((file, index: number) : boolean => files.findIndex((other) : boolean => other.name === file.name) === index);
        for (const file of unique) await fs.writeFile(path.join(root, `${String(file.name)}.txt`), file.body);
        const paths: readonly string[] = unique.map((file) : string => `${String(file.name)}.txt`);
        await runSpec(zipTool, { archive: "archive.zip", paths }, sb);
        await runSpec(unzipTool, { archive: "archive.zip", mode: "extract", directory: "out" }, sb);
        for (const file of unique) expect(await fs.readFile(path.join(root, "out", `${String(file.name)}.txt`), "utf8")).toBe(file.body);
      },
    ), { numRuns: 15, seed: 42 });
  }, 120_000);
});
