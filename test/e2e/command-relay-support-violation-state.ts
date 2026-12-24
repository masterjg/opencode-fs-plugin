import type { DeepReadonly } from '../../src/core/readonly.js';
import { isRecord } from '../values.js';
import { runtimeField } from './command-mock-runtime.js';
import { ZERO } from '../../src/core/numbers.js';

/** One procage violation rendered into the tool output. */
export interface ViolationLike {
  readonly deniedBy: string;
  readonly message: string;
  readonly operation: string;
  readonly pid: number;
  readonly process: string;
  readonly repeats: number;
  readonly target: string | null;
}

/** Per-test violation mock state. */
export interface MockState {
  abortInCage?: AbortController;
  calls: DeepReadonly<Record<string, unknown>>[];
  closed: number;
  gapOnFirst?: boolean;
  kill: number;
  rejectCage?: boolean;
  spawns: number;
  violations: ViolationLike[];
}

/** Builds a fresh mock state for one test. */
export const emptyState = function emptyState(): MockState {
  return {
    ...{ calls: [], closed: ZERO },
    ...{ kill: ZERO, spawns: ZERO },
    ...{ violations: [] },
  };
};

const isMockState = (value: unknown): value is MockState => isRecord(value)
  && Array.isArray(value.calls)
  && typeof value.spawns === 'number';

/** Returns the current test's violation mock state. */
export const violationState = (): MockState => {
  const value: unknown = runtimeField('violationState');
  if (isMockState(value)) {
    const state: MockState = value;
    return state;
  }
  throw new Error('violation test runtime state is unavailable');
};
