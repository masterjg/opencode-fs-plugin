import { getRuntime, type Runtime } from '../../src/core/runtime.js';
import { magic0 } from '../magic-numbers.js';

/** Counter fields recorded by the abort mocks. */
interface AbortCounterShape {
  cages: number;
  closed: number;
  kills: number;
  spawns: number;
}

type AbortFlagNames
  = 'invalidPolicy' | 'outputAborts' | 'outputThrows' | 'spawnAborts' | 'spawnThrows' | 'startAborts' | 'startThrows';
type AbortFlagShape = Record<AbortFlagNames, boolean>;

/** Stage flags and counters that the relay and procage mocks read and write. */
export interface AbortState extends AbortCounterShape, AbortFlagShape {
  controller?: AbortController;
}

/** A runtime carrying the abort mock state. */
export interface AbortRuntime extends Runtime {
  abortState: AbortState;
}

/** Optional stage flags that a scenario applies. */
export type AbortFlags = Partial<Pick<AbortState, AbortFlagNames>>;

/** Counter values expected after a scenario. */
export type AbortCounters = Partial<Record<'cages' | 'closed' | 'kills' | 'spawns', number>>;

/** Counter keys checked after every abort scenario. */
export const COUNTER_NAMES: readonly ('cages' | 'closed' | 'kills' | 'spawns')[] = [
  'cages',
  'closed',
  'kills',
  'spawns',
];

/**
 * Checks whether a runtime carries the abort mock state.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime is an abort test runtime.
 */
const isAbortRuntime = (value: unknown): value is AbortRuntime => typeof value === 'object'
  && value !== null
  && 'abortState' in value;

/**
 * Returns the current test's abort runtime.
 *
 * @returns The abort test runtime.
 */
export const abortRuntime = function abortRuntime(): AbortRuntime {
  const runtime: Runtime = getRuntime();
  const state: AbortRuntime | null = isAbortRuntime(runtime) ? runtime : null;
  if (state === null) {
    throw new Error('abort test runtime state is unavailable');
  }
  return state;
};

/**
 * Returns a fresh per-test abort state.
 *
 * @returns Abort mock state.
 */
export const freshState = function freshState(): AbortState {
  const flags: AbortFlagShape = {
    invalidPolicy: false,
    outputAborts: false,
    outputThrows: false,
    spawnAborts: false,
    spawnThrows: false,
    startAborts: false,
    startThrows: false,
  };
  return {
    cages: magic0,
    closed: magic0,
    kills: magic0,
    spawns: magic0,
    ...flags,
  };
};
