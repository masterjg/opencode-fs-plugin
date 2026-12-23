import { getRuntime, type Runtime } from '../../src/core/runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { magic0 } from '../magic-numbers.js';

/** One procage violation rendered into the tool output. */
export interface ViolationLike {
  deniedBy: string;
  message: string;
  operation: string;
  pid: number;
  process: string;
  repeats: number;
  target: string | null;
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

interface ViolationRuntime extends Runtime {
  violationState: MockState;
}

/**
 * Checks whether a runtime carries the violation mock state.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime is a violation test runtime.
 */
const isViolationRuntime = function isViolationRuntime(value: unknown): value is ViolationRuntime {
  return typeof value === 'object' && value !== null && 'violationState' in value;
};

/**
 * Returns the current violation test runtime.
 *
 * @returns The violation test runtime.
 */
const violationRuntime = function violationRuntime(): ViolationRuntime {
  const runtime: Runtime = getRuntime();
  if (!isViolationRuntime(runtime)) {
    throw new Error('violation test runtime state is unavailable');
  }
  return runtime;
};

/**
 * Builds a fresh mock state for one test.
 *
 * @returns The initial state.
 */
export const emptyState = function emptyState(): MockState {
  return {
    calls: [],
    closed: magic0,
    kill: magic0,
    spawns: magic0,
    violations: [],
  };
};

/**
 * Returns the current test's violation mock state.
 *
 * @returns The per-test state.
 */
export const violationState = function violationState(): MockState {
  return violationRuntime().violationState;
};
