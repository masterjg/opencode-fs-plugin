import { getRuntime, type Runtime } from "../../src/core/runtime.js";
import { magic0 } from "../magic-numbers.js";

/** Stage flags and counters that the relay and procage mocks read and write. */
export interface AbortState {
  cages: number;
  closed: number;
  controller?: AbortController;
  invalidPolicy: boolean;
  kills: number;
  outputAborts: boolean;
  outputThrows: boolean;
  spawnAborts: boolean;
  spawns: number;
  spawnThrows: boolean;
  startAborts: boolean;
  startThrows: boolean;
}

/** A runtime carrying the abort mock state. */
export interface AbortRuntime extends Runtime {
  abortState: AbortState;
}

/** Optional stage flags that a scenario applies. */
export type AbortFlags = Partial<Pick<AbortState, "invalidPolicy" | "outputAborts" | "outputThrows" | "spawnAborts" | "spawnThrows" | "startAborts" | "startThrows">>;

/** Counter values expected after a scenario. */
export type AbortCounters = Partial<Record<"cages" | "closed" | "kills" | "spawns", number>>;

/** Counter keys checked after every abort scenario. */
export const COUNTER_NAMES: readonly ("cages" | "closed" | "kills" | "spawns")[] = ["cages", "closed", "kills", "spawns"];

/**
 * Checks whether a runtime carries the abort mock state.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime is an abort test runtime.
 */
const isAbortRuntime = function isAbortRuntime(value: unknown): value is AbortRuntime {
  return typeof value === "object" && value !== null && "abortState" in value;
};

/**
 * Returns the current test's abort runtime.
 *
 * @returns The abort test runtime.
 */
export const abortRuntime = function abortRuntime(): AbortRuntime {
  const runtime: Runtime = getRuntime();
  if (!isAbortRuntime(runtime)) {throw new Error("abort test runtime state is unavailable");}
  return runtime;
};

/**
 * Returns a fresh per-test abort state.
 *
 * @returns Abort mock state.
 */
export const freshState = function freshState(): AbortState {
  const initial: AbortState = {
    cages: magic0,
    closed: magic0,
    invalidPolicy: false,
    kills: magic0,
    outputAborts: false,
    outputThrows: false,
    spawnAborts: false,
    spawns: magic0,
    spawnThrows: false,
    startAborts: false,
    startThrows: false,
  };
  return initial;
};
