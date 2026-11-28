/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { statTool } from "../../src/tools/stat.js";
import { makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  for (const root of (((roots.splice(0) as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

async function setup(): Promise<{ root: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-stat-parity-");
  roots.push(root);
  await fs.writeFile(path.join(root, "a"), "hello");
  return { root, sb: await Sandbox.create(root) };
}

describe("stat parity tokens", () : void => {
  it("formats mount point, raw mode, device and birth-time tokens", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ paths?: string[]; path?: string; follow?: boolean; format?: string; terse?: boolean; filesystem?: boolean; }> = await runSpec(
      statTool,
      { paths: ["a", "a"], format: "%n|%m|%r|%f|%w|%W|%C|%L" },
      sb,
    );
    const text: string = result.result.stdout.toString();
    expect(text).toContain(path.join(root, "a"));
    expect(text).toContain("|?|");
    expect(text.split("\n")).toHaveLength(2);
  });

  it("supports terse output", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ paths?: string[]; path?: string; follow?: boolean; format?: string; terse?: boolean; filesystem?: boolean; }> = await runSpec(
                                                                                                                                                          statTool,
                                                                                                                                                          { paths: ["a"], terse: true },
                                                                                                                                                          sb,
                                                                                                                                                        );
    const fields: string[] = result.result.stdout.toString().trim().split(" ");
    expect(fields[0]).toBe("a");
    expect(fields.length).toBe(15);
  });
});
