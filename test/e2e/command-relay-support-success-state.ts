import { getRuntime, type Runtime } from "../../src/core/runtime.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import type { namedKey165 } from "../named-keys.js";

/** The verdict the relay gave one flow. */
export interface Decision {
  readonly reason: string;
  readonly verdict: number;
}

/** One filesystem rule of the policy document. */
export interface PolicyRule {
  readonly access: string;
  readonly target: { readonly subpath: string };
}

/** The policy document the mocked preset hands out. */
export interface MockPolicy {
  readonly fs: readonly PolicyRule[];
  readonly ipc: { readonly [namedKey165]: readonly unknown[] };
  readonly net: string;
}

/** Relay state the procage mock records for the running test. */
export interface MockState {
  closed: number;
  decision?: Decision;
  options?: DeepReadonly<Record<string, unknown>>;
  policy?: MockPolicy;
  repeatDecision?: Decision;
  spawnEnv: DeepReadonly<Record<string, string>> | undefined;
}

/** The per-test runtime carrying the relay state. */
interface RelayRuntime extends Runtime {
  relayState: MockState;
}

/**
 * Checks whether a runtime carries the relay mock state.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime is a relay test runtime.
 */
const isRelayRuntime = function isRelayRuntime(value: unknown): value is RelayRuntime {
  return typeof value === "object" && value !== null && "relayState" in value;
};

/**
 * Returns the current test's relay runtime.
 *
 * @returns The relay test runtime.
 */
export const relayRuntime = function relayRuntime(): RelayRuntime {
  const runtime: Runtime = (getRuntime());
  if (!isRelayRuntime(runtime)) {throw (new Error("relay test runtime state is unavailable"));}
  return runtime;
};

/**
 * Returns the relay state of the running test.
 *
 * @returns The per-test relay state.
 */
export const relayState = function relayState(): MockState {
  return (relayRuntime()).relayState;
};
