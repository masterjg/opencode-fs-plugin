import { aroundEach, describe, expect, it, vi } from "vitest";
import { type Sandbox } from "../../src/core/sandbox.js";
import { commandTool } from "../../src/tools/command.js";
import { getRuntime, withRuntime, type Runtime } from "../../src/core/runtime.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";

aroundEach(async (runTest: () => Promise<void>): Promise<void> => {
  await withRuntime({ ...getRuntime(), abortState: freshState() } as AbortRuntime, runTest);
});

/** Stage flags and counters that the relay and procage mocks read and write. */
interface AbortState {
  controller?: AbortController;
  startAborts: boolean; startThrows: boolean; spawnAborts: boolean;
  spawnThrows: boolean; outputAborts: boolean; outputThrows: boolean;
  closed: number;
  cages: number;
  spawns: number;
  kills: number;
}

type AbortRuntime = Runtime & { abortState: AbortState };
type AbortFlags = Partial<Pick<AbortState, "startAborts" | "startThrows" | "spawnAborts" | "spawnThrows" | "outputAborts" | "outputThrows">>;
type AbortCounters = Partial<Record<"closed" | "cages" | "spawns" | "kills", number>>;

interface RejectedRun { name: string; flags: AbortFlags; error: string; pattern?: RegExp; counts?: AbortCounters }
interface CompletedRun { name: string; flags: AbortFlags; body: Record<string, unknown>; counts?: AbortCounters }
type Scenario = RejectedRun | CompletedRun;
interface AbortFixture { sb: Sandbox; controller: AbortController }

vi.mock("../../src/core/relay-control.js", async (): Promise<{ RelayControlServer: typeof RelayControlServer }> => {
  const { getRuntime: readRuntime } = await import("../../src/core/runtime.js");

  /** Mock relay server: aborts or throws on start, and counts its closes. */
  class RelayControlServer {
    /**
     * Optionally aborts or throws, then reports a fake control socket.
     *
     * @returns Fake socket path.
     */
    async start(): Promise<string> {
      const current: AbortState = (readRuntime() as AbortRuntime).abortState;
      if (current.startAborts) current.controller?.abort();
      if (current.startThrows) throw new Error("relay start failed");
      return "/tmp/fake-relay.sock";
    }

    /**
     * Records the close call.
     *
     * @returns Resolved promise.
     */
    async close(): Promise<void> {
      (readRuntime() as AbortRuntime).abortState.closed += 1;
    }
  }

  return { RelayControlServer };
});

vi.mock("procage", async (): Promise<{ Policy: typeof Policy; Cage: typeof Cage; CapabilityGapError: typeof CapabilityGapError }> => {
  const procageRuntime = await import("../../src/core/runtime.js");
  const emptyOutput = { timedOut: false, exitCode: 0, stderr: Buffer.alloc(0), signal: null, stdout: Buffer.alloc(0) };

  /** Mock capability error for the fallback path. */
  class CapabilityGapError extends Error {}

  const policyDocument = { fs: [], net: "none", ipc: { unix_sockets: [] } };
  /** Minimal policy factory accepted by the command tool. */
  const Policy = { preset: (): { toJSON: () => typeof policyDocument } => ({ toJSON: (): typeof policyDocument => policyDocument }), fromJSON: (): Record<string, never> => ({}) };

  /** Mock cage that aborts or throws at the configured stage. */
  class Cage {
    /** Records the cage construction. */
    constructor() {
      (procageRuntime.getRuntime() as AbortRuntime).abortState.cages += 1;
    }

    /**
     * Applies the configured spawn behavior and exposes canned child hooks.
     *
     * @returns Child handle used by the command tool.
     */
    async spawn(): Promise<{ output: () => Promise<typeof emptyOutput>; violations: () => Promise<never[]>; kill: () => void; close: () => void }> {
      const current: AbortState = (procageRuntime.getRuntime() as AbortRuntime).abortState;
      current.spawns += 1;
      if (current.spawnAborts) current.controller?.abort();
      if (current.spawnThrows) throw new Error("spawn failed");
      /**
       * Applies the configured output behavior.
       *
       * @returns Canned empty child output.
       */
      const output = async (): Promise<typeof emptyOutput> => {
        if (current.outputAborts) current.controller?.abort();
        if (current.outputThrows) throw new Error("output failed");
        return emptyOutput;
      };
      return { output, violations: async (): Promise<never[]> => [], kill: (): void => { (procageRuntime.getRuntime() as AbortRuntime).abortState.kills += 1; }, close: (): void => { return; } };
    }
  }

  return { Policy, Cage, CapabilityGapError } as const;
});

/**
 * Returns a fresh per-test abort state.
 *
 * @returns Abort mock state.
 */
function freshState(): AbortState {
  const initial: AbortState = {
    startAborts: false, startThrows: false, spawnAborts: false,
    spawnThrows: false, outputAborts: false, outputThrows: false,
    closed: 0,
    cages: 0,
    spawns: 0,
    kills: 0,
  };
  return initial;
}

/**
 * Creates a sandbox and hands its abort signal to the test state.
 *
 * @returns The sandbox and its controller.
 */
async function setup(): Promise<AbortFixture> {
  const { sb }: { sb: Sandbox } = await makeSandbox("fs-command-abort-");
  const controller: AbortController = new AbortController();
  const current: AbortState = (getRuntime() as AbortRuntime).abortState;
  current.controller = controller;
  return { sb, controller };
}

/**
 * Runs the command tool once with the test's abort signal wired in.
 *
 * @param sb - Sandbox for the run.
 * @param controller - Controller whose signal drives the tool.
 * @returns The tool run result.
 */
const invoke = (sb: Sandbox, controller: AbortController): Promise<RunSpecResult<unknown>> =>
  runSpec(commandTool, { command: "node", args: ["-e", ""] }, sb, { allowCommands: ["node"], signal: controller.signal });

const SCENARIOS: readonly Scenario[] = [
  { name: "refuses to run when the abort arrives during relay start", flags: { startAborts: true }, error: "interrupted", counts: { cages: 0, spawns: 0, closed: 1 } },
  { name: "does not fall back to an offline child when relay start aborts and fails", flags: { startAborts: true, startThrows: true }, error: "interrupted", counts: { cages: 0, spawns: 0 } },
  { name: "falls back to networking off when relay start fails without an abort", flags: { startThrows: true }, body: { network: false, networkMode: "disabled", exitCode: 0 }, counts: { cages: 1, spawns: 1 } },
  { name: "kills a child when the abort arrives during spawn", flags: { spawnAborts: true }, body: { aborted: true, exitCode: 130 }, counts: { spawns: 1, kills: 1 } },
  { name: "fails as interrupted when spawn rejects after an abort", flags: { spawnAborts: true, spawnThrows: true }, error: "interrupted", counts: { kills: 0 } },
  { name: "reports a child output failure after an abort as interrupted", flags: { outputAborts: true, outputThrows: true }, body: { aborted: true, exitCode: 130, timedOut: false }, counts: { closed: 1 } },
  { name: "reports a child output failure without an abort as unsupported", flags: { outputThrows: true }, error: "unsupported", pattern: /exec failed/ },
  { name: "reports a spawn failure when no abort occurred", flags: { spawnThrows: true }, error: "unsupported", pattern: /exec spawn failed/ },
];

/** Suite title for the abort edge cases. */
const ABORT_SUITE = "command abort edges";

/**
 * Asserts one abort scenario end to end.
 *
 * @param scenario - Scenario row.
 * @returns Nothing after the assertions pass.
 */
const runScenario = async (scenario: Scenario): Promise<void> => {
  const { sb, controller }: AbortFixture = await setup();
  const current: AbortState = (getRuntime() as AbortRuntime).abortState;
  Object.assign(current, scenario.flags);
  const run: Promise<RunSpecResult<unknown>> = invoke(sb, controller);
  if ("error" in scenario) {
    await expect(run).rejects.toMatchObject(scenario.pattern === undefined ? { code: scenario.error } : { code: scenario.error, message: expect.stringMatching(scenario.pattern) });
  } else {
    const result: RunSpecResult<unknown> = await run;
    expect(JSON.parse(result.result.stdout.toString())).toMatchObject(scenario.body);
  }
  for (const [counter, expected] of Object.entries(scenario.counts ?? {})) expect(current[counter as keyof AbortState]).toBe(expected);
}

describe(ABORT_SUITE, (): void => {
  for (const scenario of SCENARIOS) it(scenario.name, (): Promise<void> => runScenario(scenario));
});
