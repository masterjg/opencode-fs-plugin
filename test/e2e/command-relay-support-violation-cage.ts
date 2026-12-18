import { magic0, magic1 } from "../magic-numbers.js";
import { type MockState, type ViolationLike, violationState } from "./command-relay-support-violation-state.js";
import { CapabilityGapError } from "./command-relay-support-violation-gap-policy.js";
import type { DeepReadonly } from "../../src/core/readonly.js";

/** Canned child output returned by the violation mock cage. */
interface ChildOutput {
  exitCode: ((number));
  signal: ((null));
  stderr: ((Buffer));
  stdout: ((Buffer));
  timedOut: ((boolean));
}

/** Child hooks exposed by the violation mock cage. */
interface ChildHandle {
  close: ((() => void));
  kill: ((() => void));
  output: ((() => Promise<ChildOutput>));
  violations: ((() => Promise<ViolationLike[]>));
}

/**
 * Checks whether the first cage construction must report a capability gap.
 *
 * @param current - Current mock state.
 * @returns True when the first attempt has the gap flag set.
 */
const gapOnFirstAttempt = function gapOnFirstAttempt(current: DeepReadonly<MockState>): boolean {
  return (current.calls.length === magic1 && (current.gapOnFirst ?? false));
};

/** Cage mock that applies the configured construction failure mode. */
export class Cage {
  private readonly recorded: ((MockState)) = violationState();

  /**
   * Records the options and optionally fails or aborts during construction.
   *
   * @param policy - Ignored policy document.
   * @param options - Cage options passed by the tool.
   */
  public constructor(policy: unknown, options?: DeepReadonly<Record<string, unknown>>) {
    Reflect.get({ policy }, "policy");
    const current: ((MockState)) = this.recorded;
    const chosen: ((DeepReadonly<Record<string, unknown>>)) = options ?? {};
    current.calls.push(chosen);
    if (gapOnFirstAttempt(current)) {
      throw new CapabilityGapError("capability gaps: net-relay unsupported", [{ construct: ("net-relay"), kind: ("unsupported") }]);
    }
    if (current.rejectCage ?? false) {throw new Error("bad policy");}
    current.abortInCage?.abort();
  }

  /**
   * Yields a child handle whose hooks reflect the configured state.
   *
   * @returns The mocked child handle.
   */
  public readonly spawn = async (): Promise<ChildHandle> => { await Promise.resolve();
    const current: ((MockState)) = this.recorded;
    current.spawns += magic1;
    return ({
      close: ((): void => {
        current.closed += magic1;
      }),
      kill: ((): void => {
        current.kill += magic1;
      }),
      output: (async (): Promise<ChildOutput> => { await Promise.resolve(); return ({
        exitCode: (magic0),
        signal: (null),
        stderr: (Buffer.alloc(magic0)),
        stdout: (Buffer.alloc(magic0)),
        timedOut: (false),
      }); }),
      violations: (async (): Promise<ViolationLike[]> => { await Promise.resolve(); return (current.violations); }),
    });
  };
}
