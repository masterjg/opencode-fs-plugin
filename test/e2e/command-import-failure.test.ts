import { afterEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import { Sandbox } from "../../src/core/sandbox.js";
import { commandTool } from "../../src/tools/command.js";
import { makeRoot, runSpec } from "../helpers.js";

// The sandbox module is unavailable on a host without procage. The dynamic
// import is the only runtime path into it, so this file rejects it.
vi.mock("procage", () : never => {
  throw new Error("procage unavailable");
});

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

describe("command procage import failure", () : void => {
  it("reports an unavailable exec sandbox", async () : Promise<void> => {
    const root: string = await makeRoot("fs-command-import-");
    roots.push(root);
    const sb: Sandbox = await Sandbox.create(root);
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        { allowCommands: ["node"] },
      ),
    ).rejects.toMatchObject({
      code: "unsupported",
      message: expect.stringMatching(/exec sandbox is unavailable/),
    });
  });
});
