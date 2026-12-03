import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { materializeArchiveEntry } from "../../src/core/archive-util.js";
import type { ResolvedTarget } from "../../src/core/sandbox.js";
import type { RunContext } from "../../src/core/types.js";
import { makeSandbox } from "../helpers.js";

const ctx: RunContext = { signal: new AbortController().signal } as unknown as RunContext;

/**
 * Creates an empty sandbox and returns its root.
 *
 * @returns Sandbox root.
 */
async function emptyRoot(): Promise<string> {
  return (await makeSandbox("fs-archive-util-")).root;
}

/**
 * Builds one resolved target.
 *
 * @param root - Sandbox root.
 * @param name - Entry name.
 * @returns A resolved target.
 */
function target(root: string, name: string): ResolvedTarget {
  return { full: path.join(root, name) } as unknown as ResolvedTarget;
}

describe("archive materialization", () : void => {
  it("writes an empty file when no payload is supplied", async () : Promise<void> => {
    const root: string = await emptyRoot();
    const full: string = path.join(root, "file");
    await materializeArchiveEntry(ctx, { target: target(root, "file"), kind: "file", mode: 0o644 });
    expect(await fs.readFile(full, "utf8")).toBe("");
  });

  it("rejects an empty symlink target", async () : Promise<void> => {
    await expect(
      materializeArchiveEntry(ctx, { target: target(await emptyRoot(), "link"), kind: "symlink", mode: 0o777 }),
    ).rejects.toThrow();
  });
});
