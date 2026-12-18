import { describe, expect, it, vi } from "vitest";
import { makeSandbox, runSpec } from "../helpers.js";
import { commandTool } from "../../src/tools/command.js";

// The sandbox module is unavailable on a host without procage. The dynamic
// Import is the only runtime path into it, so this file rejects it.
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
    const pending: ReturnType<typeof runSpec> = runSpec(
      commandTool,
      { args: ["-e", ""], command: "node" },
      sb,
      { allowCommands: ["node"] },
    );
    await expect(pending).rejects.toMatchObject({ code: "unsupported" });
    await expect(pending).rejects.toThrow(/exec sandbox is unavailable/u);
  };

  it("reports an unavailable exec sandbox", reportsUnavailable);
});
