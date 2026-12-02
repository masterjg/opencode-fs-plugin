import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import { Sandbox } from "../../src/core/sandbox.js";
import { sortTool } from "../../src/tools/sort.js";
import { bufferStream, makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Runs the sort tool against a fresh sandbox with text stdin.
 *
 * @param {Record<string, unknown>} input
 * @param {string} text
 * @returns {Promise<Awaited<ReturnType<typeof runSpec>>>}
 */
async function run(
  input: Record<string, unknown>,
  text: string,
): Promise<Awaited<ReturnType<typeof runSpec>>> {
  const root: string = await makeRoot("fs-sort-parity-");
  roots.push(root);
  return runSpec(
    sortTool,
    input,
    await Sandbox.create(root),
    { stdin: bufferStream(text) },
  );
}

describe("sort parity flags", () : void => {
  it("supports dictionary and non-printing filters", async () : Promise<void> => {
    const dictionary: RunSpecResult<unknown> = await run({ dictionary: true }, "a-b\nab\n");
    expect(dictionary.result.stdout.toString()).toBe("a-b\nab\n");

    const nonPrinting: RunSpecResult<unknown> = await run({ ignoreNonPrinting: true }, "a\x01b\nab\n");
    expect(nonPrinting.result.stdout.toString()).toBe("a\x01b\nab\n");
  });

  it("sorts general numeric and human sizes", async () : Promise<void> => {
    const general: RunSpecResult<unknown> = await run({ generalNumeric: true }, "1e2\n20\n3\n");
    expect(general.result.stdout.toString()).toBe("3\n20\n1e2\n");

    const human: RunSpecResult<unknown> = await run({ humanNumeric: true }, "1M\n500\n2K\n");
    expect(human.result.stdout.toString()).toBe("500\n2K\n1M\n");

    const nonNumeric: RunSpecResult<unknown> = await run({ humanNumeric: true }, "abc\n1K\n");
    expect(nonNumeric.result.stdout.toString()).toBe("abc\n1K\n");
  });

  it("sorts versions naturally", async () : Promise<void> => {
    const result: RunSpecResult<unknown> = await run({ version: true }, "v1.10\nv1.2\nv1.2.1\n");
    expect(result.result.stdout.toString()).toBe("v1.2\nv1.2.1\nv1.10\n");

    const text: RunSpecResult<unknown> = await run({ version: true }, "b1\na1\n");
    expect(text.result.stdout.toString()).toBe("a1\nb1\n");

    const equal: RunSpecResult<unknown> = await run({ version: true }, "v1.2\nv1.2\n");
    expect(equal.result.stdout.toString()).toBe("v1.2\nv1.2\n");

    const empty: RunSpecResult<unknown> = await run({ version: true }, "\n\n1\n");
    expect(empty.result.stdout.toString()).toBe("\n\n1\n");

    const shorterRight: RunSpecResult<unknown> = await run({ version: true }, "a\na1\n");
    expect(shorterRight.result.stdout.toString()).toBe("a\na1\n");

    const shorterLeft: RunSpecResult<unknown> = await run({ version: true }, "a1\na\n");
    expect(shorterLeft.result.stdout.toString()).toBe("a\na1\n");
  });

  it("uses a stable sort when requested", async () : Promise<void> => {
    const defaultSort: RunSpecResult<unknown> = await run({ field: 1, separator: ":" }, "a:2\na:1\n");
    expect(defaultSort.result.stdout.toString()).toBe("a:1\na:2\n");

    const stable: RunSpecResult<unknown> = await run({
      field: 1,
      separator: ":",
      stable: true,
    }, "a:2\na:1\n");
    expect(stable.result.stdout.toString()).toBe("a:2\na:1\n");

    const missingField: RunSpecResult<unknown> = await run({ field: 3 }, "a b\nc d\n");
    expect(missingField.result.stdout.toString()).toBe("a b\nc d\n");
  });

  it("supports GNU key ranges and modifiers", async () : Promise<void> => {
    const numeric: RunSpecResult<unknown> = await run({ keys: ["2,2n"] }, "x 10\ny 2\n");
    expect(numeric.result.stdout.toString()).toBe("y 2\nx 10\n");

    const reverse: RunSpecResult<unknown> = await run({ keys: ["2,2nr"] }, "x 10\ny 2\n");
    expect(reverse.result.stdout.toString()).toBe("x 10\ny 2\n");

    const chars: RunSpecResult<unknown> = await run({ keys: ["2.1,2.2"] }, "x ac\ny ab\n");
    expect(chars.result.stdout.toString()).toBe("y ab\nx ac\n");

    const multiple: RunSpecResult<unknown> = await run({ keys: ["1,1", "2,2n"] }, "b 1\na 2\na 1\n");
    expect(multiple.result.stdout.toString()).toBe("a 1\na 2\nb 1\n");

    const toEnd: RunSpecResult<unknown> = await run({ keys: ["2"] }, "x 2\ny 10\n");
    expect(toEnd.result.stdout.toString()).toBe("y 10\nx 2\n");

    const blanks: RunSpecResult<unknown> = await run({ keys: ["2b"] }, "x  b\ny a\n");
    expect(blanks.result.stdout.toString()).toBe("y a\nx  b\n");

    const separated: RunSpecResult<unknown> = await run({ keys: ["2,2n"], separator: ":" }, "x:10\ny:2\n");
    expect(separated.result.stdout.toString()).toBe("y:2\nx:10\n");

    const tieReverse: RunSpecResult<unknown> = await run({ ignoreCase: true, reverse: true }, "A\na\n");
    expect(tieReverse.result.stdout.toString().trim().split("\n").sort()).toEqual(["A", "a"]);

    await expect(run({ keys: ["bad"] }, "a\n")).rejects.toMatchObject({ code: "invalid" });
  });

  it("supports NUL-separated input and output", async () : Promise<void> => {
    const result: RunSpecResult<unknown> = await run({ zeroTerminated: true }, "b\0a");
    expect(result.result.stdout.toString()).toBe("a\0b\0");
  });

  it("checks sorted and unsorted input", async () : Promise<void> => {
    const sorted: RunSpecResult<unknown> = await run({ check: true }, "a\nb\n");
    expect(sorted.result.exitCode).toBe(0);
    expect(sorted.result.metadata).toMatchObject({ checked: true });

    const unsorted: RunSpecResult<unknown> = await run({ check: true }, "b\na\n");
    expect(unsorted.result.exitCode).toBe(1);
    expect(unsorted.result.stdout.toString()).toContain("disorder at line 2");

    const quiet: RunSpecResult<unknown> = await run({ checkQuiet: true }, "b\na\n");
    expect(quiet.result.exitCode).toBe(1);
    expect(quiet.result.stdout.length).toBe(0);
  });
});
