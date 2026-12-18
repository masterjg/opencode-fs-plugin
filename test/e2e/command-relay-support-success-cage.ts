import { collectRelayDecisions, type RelayDecisions } from "./command-relay-support-success-frames.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { type MockState, relayRuntime, relayState } from "./command-relay-support-success-state.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { stringOf } from "../values.js";

/** Canned child output returned by the success mock cage. */
interface ChildOutput {
  exitCode: number;
  signal: null;
  stderr: Buffer;
  stdout: Buffer;
  timedOut: boolean;
}

/** One mock child handle, as the command tool consumes it. */
interface ChildHandle {
  close: () => void;
  kill: () => void;
  output: () => Promise<ChildOutput>;
  violations: () => Promise<never[]>;
}

/**
 * Builds the canned child handle for the recorded relay verdict.
 *
 * @returns A handle whose output follows the decision.
 */
const childHandle = function childHandle(): ChildHandle {
  const state: MockState = relayState();
  const allowed: boolean = state.decision?.verdict === magic1;
  return {
    close: (): void => {
      state.closed += magic1;
    },
    kill: (): void => {
      Reflect.get(state, "closed");
    },
    output: async (): Promise<ChildOutput> => { await Promise.resolve(); return ({
      exitCode: allowed ? magic0 : magic1,
      signal: null,
      stderr: Buffer.alloc(magic0),
      stdout: Buffer.from(allowed ? "allowed" : "denied"),
      timedOut: false,
    }); },
    violations: async (): Promise<never[]> => { await Promise.resolve(); return []; },
  };
};

/** Cage stub that drives a real relay control handshake. */
export class Cage {
  private readonly runtime = relayRuntime();

  /**
   * Stores the cage options for the test.
   *
   * @param policy - Policy document handed to the real constructor.
   * @param options - Cage options including the relay endpoint.
   */
  public constructor(policy: unknown, options: DeepReadonly<Record<string, unknown>>) {
    Reflect.get({ policy }, "policy");
    this.runtime.relayState.options = options;
  }

  /**
   * Performs the relay handshake and returns a canned child result.
   *
   * @param command - Child command line.
   * @param spawnOptions - Spawn options carrying the child environment.
   * @returns A canned child handle.
   */
  public readonly spawn = async (command: readonly string[], spawnOptions: DeepReadonly<{ env?: Record<string, string> }>): Promise<ChildHandle> => {
    Reflect.get({ command }, "command");
    const state: MockState = this.runtime.relayState;
    state.spawnEnv = spawnOptions.env;
    const socketPath: unknown = state.options?.relay_control_socket;
    if (typeof socketPath !== "string") {throw new TypeError("relay control socket missing");}
    const runId: string = stringOf(state.options?.relay_run_id, "relay_run_id");
    const decisions: RelayDecisions = await collectRelayDecisions(socketPath, runId);
    state.decision = decisions.decision;
    state.repeatDecision = decisions.repeatDecision;
    return childHandle();
  };
}
