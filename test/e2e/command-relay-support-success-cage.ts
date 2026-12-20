import { type ChildHandle, type ChildOutput, childOutput, closedChildHandle } from "./command-mock-child.js";
import { collectRelayDecisions, type RelayDecisions } from "./command-relay-support-success-frames.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { type MockState, relayRuntime, relayState } from "./command-relay-support-success-state.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { stringOf } from "../values.js";

/**
 * Builds the canned child handle for the recorded relay verdict.
 *
 * @returns A handle whose output follows the decision.
 */
const childHandle = function childHandle(): ChildHandle {
  const state: MockState = relayState();
  const allowed: boolean = state.decision?.verdict === magic1;
  return closedChildHandle(
    (): void => { state.closed += magic1; },
    (): void => { Reflect.get(state, "closed"); },
    (): ChildOutput => childOutput(allowed ? magic0 : magic1, allowed ? "allowed" : "denied"),
  );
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
