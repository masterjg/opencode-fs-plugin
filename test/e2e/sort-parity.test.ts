import { describe, expect, it } from "vitest";
import { Sandbox } from "../../src/core/sandbox.js";
import { sortTool } from "../../src/tools/sort.js";
import { bufferStream, makeRoot, runSpec, type RunSpecResult } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

type Args = Record<string, unknown>;

/**
 * Runs the sort tool against a fresh sandbox with text stdin.
 *
 * @param input -
 * @param text -
 * @returns
 */
async function run(input: Args, text: string): Promise<RunSpecResult<unknown>> {
  const root: string = await makeRoot("fs-sort-parity-");
  runtimeRoots().push(root);
  return runSpec(
    sortTool,
    input,
    await Sandbox.create(root),
    { stdin: bufferStream(text) },
  );
}

/**
 * Decodes the stdout of a completed sort run.
 *
 * @param result -
 * @returns
 */
function stdoutOf<T>(result: RunSpecResult<T>): string {
  return Buffer.from(result.result.stdout).toString("utf8");
}

/**
 * Runs one version-sorted input.
 *
 * @param feed -
 * @returns
 */
async function versioned(feed: string): Promise<string> {
  return stdoutOf(await run({ version: true }, feed));
}

const PARITY: Readonly<Record<string, () => Promise<void>>> = {
  "supports dictionary and non-printing filters": async (): Promise<void> => {
    const filters: readonly (readonly [Args, string])[] = [
      [{ dictionary: true }, "a-b\nab\n"],
      [{ ignoreNonPrinting: true }, "a\x01b\nab\n"],
    ];
    for (const [flags, feed] of filters) expect(stdoutOf(await run(flags, feed))).toBe(feed);
  },
  "sorts general numeric and human sizes": async (): Promise<void> => {
    const readings = [
      { flags: { generalNumeric: true }, feed: "1e2\n20\n3\n", want: "3\n20\n1e2\n" },
      { flags: { humanNumeric: true }, feed: "1M\n500\n2K\n", want: "500\n2K\n1M\n" },
      { flags: { humanNumeric: true }, feed: "abc\n1K\n", want: "abc\n1K\n" },
    ];
    const outputs: readonly string[] = await Promise.all(
      readings.map(async ({ flags, feed }): Promise<string> => stdoutOf(await run(flags, feed))),
    );
    expect(outputs).toEqual(readings.map(({ want }): string => want));
  },
  "sorts versions naturally": async (): Promise<void> => {
    const ordered: readonly [string, string] = ["v1.10\nv1.2\nv1.2.1\n", "v1.2\nv1.2.1\nv1.10\n"];
    expect(await versioned(ordered[0])).toBe(ordered[1]);

    const pairs: readonly (readonly [string, string])[] = [
      ["b1\na1\n", "a1\nb1\n"],
      ["v1.2\nv1.2\n", "v1.2\nv1.2\n"],
    ];
    for (const [feed, wanted] of pairs) {
      expect(await versioned(feed)).toBe(wanted);
    }

    const stable: readonly string[] = [
      "\n\n1\n",
      "a\na1\n",
      "a1\na\n",
    ];
    expect(await Promise.all(stable.map(versioned))).toEqual([
      "\n\n1\n",
      "a\na1\n",
      "a\na1\n",
    ]);
  },
  "uses a stable sort when requested": async (): Promise<void> => {
    const keyed = { field: 1, separator: ":" };
    const rows = [
      { flags: keyed, feed: "a:2\na:1\n", wanted: "a:1\na:2\n" },
      { flags: { ...keyed, stable: true }, feed: "a:2\na:1\n", wanted: "a:2\na:1\n" },
      { flags: { field: 3 }, feed: "a b\nc d\n", wanted: "a b\nc d\n" },
    ];
    for (const row of rows) {
      expect(stdoutOf(await run(row.flags, row.feed))).toBe(row.wanted);
    }
  },
  "supports GNU key ranges and modifiers": async (): Promise<void> => {
    const numeric: readonly (readonly [readonly string[], string, string])[] = [
      [["2,2n"], "x 10\ny 2\n", "y 2\nx 10\n"],
      [["2,2nr"], "x 10\ny 2\n", "x 10\ny 2\n"],
      [["2.1,2.2"], "x ac\ny ab\n", "y ab\nx ac\n"],
    ];
    const numericOutputs = await Promise.all(
      numeric.map(async ([keys, feed]) => stdoutOf(await run({ keys }, feed))),
    );
    expect(numericOutputs).toEqual(numeric.map(([, , wanted]) => wanted));

    const selectors = [
      { keys: ["1,1", "2,2n"], feed: "b 1\na 2\na 1\n", wanted: "a 1\na 2\nb 1\n" },
      { keys: ["2"], feed: "x 2\ny 10\n", wanted: "y 10\nx 2\n" },
      { keys: ["2b"], feed: "x  b\ny a\n", wanted: "y a\nx  b\n" },
      { keys: ["1,1"], feed: "a 2\na 1\n", wanted: "a 1\na 2\n" },
    ];
    for (const { keys, feed, wanted } of selectors) {
      expect(stdoutOf(await run({ keys }, feed))).toBe(wanted);
    }

    const separated = await run({ keys: ["2,2n"], separator: ":" }, "x:10\ny:2\n");
    expect(stdoutOf(separated)).toBe("y:2\nx:10\n");

    const tie = await run({ ignoreCase: true, reverse: true }, "A\na\n");
    expect(stdoutOf(tie).trim().split("\n").sort()).toEqual(["A", "a"]);

    await expect(run({ keys: ["bad"] }, "a\n")).rejects.toMatchObject({ code: "invalid" });
  },
  "supports NUL-separated input and output": async (): Promise<void> => {
    const sealed = await run({ zeroTerminated: true }, "b\0a");
    expect(stdoutOf(sealed)).toBe("a\0b\0");
  },
  "checks sorted and unsorted input": async (): Promise<void> => {
    const ordered = await run({ check: true }, "a\nb\n");
    expect(ordered.result).toMatchObject({ exitCode: 0, metadata: { checked: true } });

    const disorder = await run({ check: true }, "b\na\n");
    expect(disorder.result.exitCode).toBe(1);
    expect(stdoutOf(disorder)).toContain("disorder at line 2");

    const quiet = await run({ checkQuiet: true }, "b\na\n");
    expect(quiet.result).toMatchObject({ exitCode: 1 });
    expect(quiet.result.stdout.length).toBe(0);
  },
};

describe("sort parity flags", () : void => {
  Object.entries(PARITY).forEach(([name, body]): void => {
    it(name, body);
  });
});
