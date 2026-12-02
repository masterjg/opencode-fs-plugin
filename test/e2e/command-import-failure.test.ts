import { describe, expect, it, vi } from "vitest";
import { commandTool } from "../../src/tools/command.js";
import { makeSandbox, runSpec } from "../helpers.js";

// The sandbox module is unavailable on a host without procage. The dynamic
// import is the only runtime path into it, so this file rejects it.
vi.mock("procage", () : never => {
  throw new Error("procage unavailable");
});

describe("command procage import failure", () : void => {
  /**
   * Runs the command tool against a sandbox whose procage import failed.
   *
   * @returns Nothing.
   */
  const reportsUnavailable: () => Promise<void> = async () : Promise<void> => {
    const { sb } = await makeSandbox("fs-command-import-");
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
  };

  it("reports an unavailable exec sandbox", reportsUnavailable);
});
