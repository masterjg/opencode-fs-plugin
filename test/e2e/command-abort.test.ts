import { aroundEach, describe, expect, it, vi } from "vitest";
import { Sandbox } from "../../src/core/sandbox.js";
import { commandTool } from "../../src/tools/command.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { makeRoot, runSpec } from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

interface AbortState {
  controller?: AbortController;
  startAborts: boolean;
  startThrows: boolean;
  spawnAborts: boolean;
  spawnThrows: boolean;
  outputAborts: boolean;
  outputThrows: boolean;
  closed: number;
  cages: number;
  spawns: number;
  kills: number;
}

vi.mock("../../src/core/relay-control.js", async () : Promise<{ RelayControlServer: typeof RelayControlServer; }> => {
  const { getRuntime: runtime } = await import("../../src/core/runtime.js");
  /**
   * Returns the current test's abort mock state.
   *
   * @returns
   */
  const state = (): AbortState => (runtime() as AbortRuntime).abortState;

  /** Mock relay control server driven by the test state. */
  class RelayControlServer {
    /**
     * Optionally aborts or throws during startup.
     *
     * @returns
     */
    async start(): Promise<string> {
      if (state().startAborts) state().controller?.abort();
      if (state().startThrows) throw new Error("relay start failed");
      return "/tmp/fake-relay.sock";
    }

    /**
     * Records the close call.
     *
     * @returns
     */
    async close(): Promise<void> {
      state().closed++;
    }
  }

  return { RelayControlServer };
});

vi.mock("procage", async () : Promise<{ Policy: typeof Policy; Cage: typeof Cage; CapabilityGapError: typeof CapabilityGapError; }> => {
  const { getRuntime: runtime } = await import("../../src/core/runtime.js");
  /**
   * Returns the current test's abort mock state.
   *
   * @returns
   */
  const state = (): AbortState => (runtime() as AbortRuntime).abortState;

  /** Mock capability error. */
  class CapabilityGapError extends Error {}

  const Policy: {
    preset: () => { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } };
    fromJSON: () => Record<string, never>;
  } = {
    preset: (): { toJSON: () => { fs: never[]; net: string; ipc: { unix_sockets: never[] } } } => ({
      toJSON: (): { fs: never[]; net: string; ipc: { unix_sockets: never[] } } => ({
        fs: [],
        net: "none",
        ipc: { unix_sockets: [] },
      }),
    }),
    fromJSON: (): Record<string, never> => ({}),
  };

  /** Mock cage that can abort or throw at each stage. */
  class Cage {
    /** Records the cage construction. */
    constructor() {
      state().cages++;
    }

    /**
     * Optionally aborts or throws during spawn and returns a canned result.
     *
     * @returns
     */
    async spawn(): Promise<{ output: () => Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: boolean; }>; violations: () => Promise<never[]>; kill: () => void; close: () => void; }> {
      state().spawns++;
      if (state().spawnAborts) state().controller?.abort();
      if (state().spawnThrows) throw new Error("spawn failed");
      return {
        output: async () : Promise<{ stdout: Buffer<ArrayBuffer>; stderr: Buffer<ArrayBuffer>; exitCode: number; signal: null; timedOut: false; }> => {
          if (state().outputAborts) state().controller?.abort();
          if (state().outputThrows) throw new Error("output failed");
          return {
            stdout: Buffer.alloc(0),
            stderr: Buffer.alloc(0),
            exitCode: 0,
            signal: null,
            timedOut: false,
          };
        },
        violations: async () : Promise<never[]> => [],
        kill: () : void => {
          state().kills++;
        },
        close: () : void => {
          return;
        },
      };
    }
  }

  return {
    Policy,
    Cage,
    CapabilityGapError,
  };
});

interface AbortRuntime extends Runtime {
  abortState: AbortState;
}

aroundEach(async (runTest: () => Promise<void>) : Promise<void> => {
  await withRuntime(
    {
      ...getRuntime(),
      abortState: {
        startAborts: false,
        startThrows: false,
        spawnAborts: false,
        spawnThrows: false,
        outputAborts: false,
        outputThrows: false,
        closed: 0,
        cages: 0,
        spawns: 0,
        kills: 0,
      },
    } as AbortRuntime,
    runTest,
  );
});

/**
 * Returns the current test's abort mock state.
 *
 * @returns
 */
function state(): AbortState {
  return (getRuntime() as AbortRuntime).abortState;
}

/**
 * Creates a sandbox and registers its abort controller.
 *
 * @returns
 */
async function setup(): Promise<{ sb: Sandbox; controller: AbortController }> {
  const root: string = await makeRoot("fs-command-abort-");
  runtimeRoots().push(root);
  const controller: AbortController = new AbortController();
  state().controller = controller;
  return { sb: await Sandbox.create(root), controller };
}

describe("command abort edges", () : void => {
  it("refuses to run when the abort arrives during relay start", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController; } = await setup();
    state().startAborts = true;
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        {
          allowCommands: ["node"],
          signal: controller.signal,
        },
      ),
    ).rejects.toMatchObject({ code: "interrupted" });

    expect(state().cages).toBe(0);
    expect(state().spawns).toBe(0);
    expect(state().closed).toBe(1);
  });

  it("does not fall back to an offline child when relay start aborts and fails", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController; } = await setup();
    state().startAborts = true;
    state().startThrows = true;
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        {
          allowCommands: ["node"],
          signal: controller.signal,
        },
      ),
    ).rejects.toMatchObject({ code: "interrupted" });

    expect(state().cages).toBe(0);
    expect(state().spawns).toBe(0);
  });

  it("falls back to networking off when relay start fails without an abort", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController; } = await setup();
    state().startThrows = true;
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      { allowCommands: ["node"], signal: controller.signal },
    );
    expect(JSON.parse(result.result.stdout.toString())).toMatchObject({
      network: false,
      networkMode: "disabled",
      exitCode: 0,
    });
    expect(state().cages).toBe(1);
    expect(state().spawns).toBe(1);
  });

  it("kills a child when the abort arrives during spawn", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController; } = await setup();
    state().spawnAborts = true;
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      { allowCommands: ["node"], signal: controller.signal },
    );
    expect(JSON.parse(result.result.stdout.toString())).toMatchObject({
      aborted: true,
      exitCode: 130,
    });
    expect(state().spawns).toBe(1);
    expect(state().kills).toBe(1);
  });

  it("fails as interrupted when spawn rejects after an abort", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController; } = await setup();
    state().spawnAborts = true;
    state().spawnThrows = true;
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        {
          allowCommands: ["node"],
          signal: controller.signal,
        },
      ),
    ).rejects.toMatchObject({ code: "interrupted" });

    expect(state().kills).toBe(0);
  });

  it("reports a child output failure after an abort as interrupted", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController } = await setup();
    state().outputAborts = true;
    state().outputThrows = true;
    const result: RunSpecResult<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: Record<string, unknown>; command: string; }> = await runSpec(
      commandTool,
      { command: "node", args: ["-e", ""] },
      sb,
      { allowCommands: ["node"], signal: controller.signal },
    );
    expect(JSON.parse(result.result.stdout.toString())).toMatchObject({
      aborted: true,
      exitCode: 130,
      timedOut: false,
    });
    expect(state().closed).toBe(1);
  });

  it("reports a child output failure without an abort as unsupported", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController } = await setup();
    state().outputThrows = true;
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        {
          allowCommands: ["node"],
          signal: controller.signal,
        },
      ),
    ).rejects.toMatchObject({ code: "unsupported", message: expect.stringMatching(/exec failed/) });
  });

  it("reports a spawn failure when no abort occurred", async () : Promise<void> => {
    const { sb, controller }: { sb: Sandbox; controller: AbortController; } = await setup();
    state().spawnThrows = true;
    await expect(
      runSpec(
        commandTool,
        { command: "node", args: ["-e", ""] },
        sb,
        {
          allowCommands: ["node"],
          signal: controller.signal,
        },
      ),
    ).rejects.toMatchObject({ code: "unsupported", message: expect.stringMatching(/exec spawn failed/) });
  });
});
