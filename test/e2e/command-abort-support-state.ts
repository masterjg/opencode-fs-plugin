import { getRuntime, type Runtime } from '../../src/core/runtime.js';
import { isRecord } from '../values.js';
import { mv } from '../magic-numbers.js';
import { runtimeField } from './command-mock-runtime.js';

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

const isAbortState = (value: unknown): value is AbortState => {
  const record: unknown = value;
  return isRecord(record) && typeof record.startAborts === 'boolean';
};

/** Returns the current test's abort runtime. */
export const abortRuntime = function abortRuntime(): AbortRuntime {
  const state: unknown = runtimeField('abortState');
  if (isAbortState(state)) {
    const runtime: Runtime = getRuntime();
    const result: AbortRuntime = { ...runtime, abortState: state };
    return result;
  }
  throw new Error('abort test runtime state is unavailable');
};

/** Returns a fresh per-test abort state. */
export const freshState = function freshState(): AbortState {
  const flags: AbortFlagShape = {
    ...{ invalidPolicy: false, outputAborts: false },
    ...{ outputThrows: false, spawnAborts: false },
    ...{ spawnThrows: false, startAborts: false },
    ...{ startThrows: false },
  };
  return {
    cages: mv('magic0'),
    closed: mv('magic0'),
    kills: mv('magic0'),
    spawns: mv('magic0'),
    ...flags,
  };
};
