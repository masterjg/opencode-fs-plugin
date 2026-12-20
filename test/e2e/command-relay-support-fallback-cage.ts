import { type CageCall, state } from "./command-relay-support-fallback-state.js";
import { type ChildHandle, type ChildOutput, childOutput, closedChildHandle } from "./command-mock-child.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { CapabilityGapError } from "./command-relay-support-fallback-gap-policy.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { existsSync } from "node:fs";

/** Mock cage that fails its first construction with a capability gap. */
export class Cage {
  private readonly recorded: typeof state = state;

  /**
   * Records the call and throws a capability gap on the first attempt.
   *
   * @param policy - Policy document passed by the tool.
   * @param options - Cage options passed by the tool.
   */
  public constructor(policy: unknown, options: DeepReadonly<CageCall> = {}) {
    Reflect.get({ policy }, "policy");
    this.recorded.calls.push(options);
    this.recorded.socketExisted.push(
      typeof options.relay_control_socket === "string" && existsSync(options.relay_control_socket),
    );
    if (this.recorded.calls.length === magic1) {
      throw new CapabilityGapError("capability gaps: net-relay on linux tier t2: no network namespace", [
        { construct: "net-relay", kind: "unsupported" },
      ]);
    }
  }

  /**
   * Returns a canned fallback child result.
   *
   * @returns The canned child handle.
   */
  public readonly spawn = async (): Promise<ChildHandle> => { await Promise.resolve();
    this.recorded.spawns += magic1;
    return closedChildHandle(
      (): void => { this.recorded.closed += magic1; },
      (): void => { Reflect.get(this.recorded, "spawns"); },
      (): ChildOutput => childOutput(magic0, "fallback"),
    );
  };
}
