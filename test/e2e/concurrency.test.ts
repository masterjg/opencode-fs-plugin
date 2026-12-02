import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { chmodTool } from "../../src/tools/chmod.ts";
import { duTool } from "../../src/tools/du.ts";
import { findTool } from "../../src/tools/find.ts";
import { grepTool } from "../../src/tools/grep.ts";
import { lsTool } from "../../src/tools/ls.ts";
import { makeRoot, runSpec } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";
import { Sandbox } from "../../src/core/sandbox.js";

const FIXTURE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  g1: { "a.log": "hit a\n", "b.log": "hit b\n", "c.log": "miss\n" },
  tree: { "one.txt": "1", "sub/two.txt": "2" },
  modes: { "rec/file": "x" },
};

const FILES: readonly (readonly [string, string])[] = Object.entries(FIXTURE).flatMap(([directory, entries]: readonly [string, Readonly<Record<string, string>>]) : readonly (readonly [string, string])[] =>
  Object.entries(entries).map(([name, body]: readonly [string, string]) : readonly [string, string] => [path.join(directory, name), body]));

interface Fixture {
  root: string;
  sb: Sandbox;
}

interface Scenario {
  title: string;
  run: (fixture: Fixture) => Promise<void>;
}

/**
 * Creates a sandbox with the parallel traversal fixture tree.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The sandbox and its root.
 */
const makeFixture = async (prefix: string = "fs-concurrency-"): Promise<Fixture> => {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  const targets: readonly string[] = FILES.map(([relative]: readonly [string, string]) : string => path.join(root, relative));
  const directories: readonly string[] = [...new Set(targets.map((target: string) : string => path.dirname(target)))];
  await Promise.all(directories.map((directory: string) : Promise<string | undefined> => fs.mkdir(directory, { recursive: true })));
  await Promise.all(FILES.map(([relative, body]: readonly [string, string]) : Promise<void> => fs.writeFile(path.join(root, relative), body)));
  return { root, sb: await Sandbox.create(root) };
};

const SCENARIOS: readonly Scenario[] = [
  {
    title: "keeps explicit grep order under concurrency",
    run: async ({ sb }: Fixture) : Promise<void> => {
      const ordered = await runSpec(grepTool, { pattern: "hit", paths: ["g1/b.log", "g1/a.log"], withFilename: true }, sb, { concurrency: 4 });
      expect(ordered.result.stdout.toString()).toBe("g1/b.log:hit b\ng1/a.log:hit a\n");
    },
  },
  {
    title: "recursive grep, find and du complete with concurrency",
    run: async ({ root, sb }: Fixture) : Promise<void> => {
      const [recursive, found, usage] = await Promise.all([
        runSpec(grepTool, { pattern: "hit", paths: ["g1"], recursive: true }, sb, { concurrency: 4 }),
        runSpec(findTool, { paths: ["tree"], type: "f" }, sb, { concurrency: 4 }),
        runSpec(duTool, { paths: ["tree"], summarize: true }, sb, { concurrency: 4 }),
      ]);
      expect(recursive.result.metadata.matched).toBe(true);
      const names: string = found.result.stdout.toString();
      expect(names.includes("one.txt") && names.includes("two.txt")).toBe(true);
      expect(usage.result.metadata.total).toBeGreaterThan(0);

      await runSpec(chmodTool, { paths: ["modes"], mode: "700", recursive: true }, sb, { concurrency: 4 });
      for (const relative of ["modes/rec/file", "modes/rec"]) {
        const mode: number = (await fs.stat(path.join(root, relative))).mode & 0o777;
        expect(mode).toBe(0o700);
      }
    },
  },
  {
    title: "lists and formats entries with bounded parallelism",
    run: async ({ sb }: Fixture) : Promise<void> => {
      const text: string = (await runSpec(lsTool, { paths: ["g1", "tree"], long: true, numericIds: true }, sb, { concurrency: 2 })).result.stdout.toString();
      expect(["a.log", "sub"].every((needle: string) : boolean => text.includes(needle))).toBe(true);
    },
  },
];

describe("parallel traversal", () : void => {
  it.each(SCENARIOS)("$title", async (scenario: Scenario) : Promise<void> => scenario.run(await makeFixture()));
});
