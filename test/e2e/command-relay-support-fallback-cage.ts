import { type CageCall, state } from "./command-relay-support-fallback-state.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { CapabilityGapError } from "./command-relay-support-fallback-gap-policy.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { existsSync } from "node:fs";

/** Canned child output returned by the fallback mock cage. */
interface FallbackOutput {
  exitCode: number;
  signal: null;
  stderr: Buffer;
  stdout: Buffer;
  timedOut: boolean;
}

/** Child hooks exposed by the fallback mock cage. */
interface FallbackChildHandle {
  close: () => ((void));
  kill: () => ((void));
  output: () => ((Promise<FallbackOutput>));
  violations: () => ((Promise<never[]>));
}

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
  public readonly spawn = async (): ((Promise<FallbackChildHandle>)) => { await Promise.resolve();
    this.recorded.spawns += magic1;
    return {
      close: (): ((void)) => {
        this.recorded.closed += magic1;
      },
      kill: (): ((void)) => {
        Reflect.get(this.recorded, "spawns");
      },
      output: async (): ((Promise<FallbackOutput>)) => { await Promise.resolve(); return {
        exitCode: magic0,
        signal: null,
        stderr: Buffer.alloc(magic0),
        stdout: Buffer.from("fallback"),
        timedOut: false,
      }; },
      violations: async (): ((Promise<never[]>)) => { await Promise.resolve(); return []; },
    };
  };
}
