import type * as fs from 'node:fs/promises';
import { aroundEach, expect } from 'vitest';
import {
  functionOf,
  isRecord,
  stringOf,
} from '../values.js';
import {
  getRuntime,
  type Runtime,
  withRuntime,
} from '../../src/core/runtime.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

export interface ChownCall {
  gid: number;
  op: 'chown' | 'lchown';
  path: string;
  uid: number;
}

interface ChownRuntime extends Runtime {
  chownCalls: ChownCall[];
}

/**
 * Checks whether a runtime carries the chown call recorder.
 *
 * @param value - Runtime to inspect.
 * @returns True when the runtime records chown calls.
 */
const isChownRuntime = function isChownRuntime(value: unknown): value is ChownRuntime {
  return isRecord(value) && Array.isArray(value.chownCalls);
};

/**
 * Returns the active runtime with chown call recording.
 *
 * @returns The recording runtime.
 */
const chownRuntime = function chownRuntime(): ChownRuntime {
  const runtime: Runtime = getRuntime();
  if (!isChownRuntime(runtime)) {
    throw new Error('chown recorder runtime is unavailable');
  }
  return runtime;
};

/**
 * Wraps the current runtime's fs so chown calls are recorded per test.
 *
 * @param runTest - Test body.
 */
const withChownRecorder = async function withChownRecorder(runTest: () => Promise<void>): Promise<void> {
  const base: Runtime = getRuntime();
  const chownCalls: ChownCall[] = [];

  /**
   * Records one chown call and delegates to the base module.
   *
   * @param op - Chown variant.
   * @param args - Call arguments.
   * @returns Resolves when the call completes.
   */
  const record = async (op: 'chown' | 'lchown', args: readonly unknown[]): Promise<void> => {
    chownCalls.push({
      gid: Number(args[magic2]),
      op,
      path: stringOf(args[magic0], 'chown path'),
      uid: Number(args[magic1]),
    });
    const operation: (...values: readonly unknown[]) => unknown = functionOf(base.fs[op]);
    await Promise.resolve(operation(...args));
  };
  const wrapped: typeof fs = new Proxy(base.fs, {
    get: (target: DeepReadonly<typeof fs>, property: string | symbol): unknown => {
      if (property === 'chown' || property === 'lchown') {
        return async (...args: readonly unknown[]): Promise<void> => await record(property, args);
      }
      return Reflect.get(target, property);
    },
  });
  const runtime: ChownRuntime = {
    ...base,
    chownCalls,
    fs: wrapped,
  };
  await withRuntime(runtime, runTest);
};

aroundEach(withChownRecorder);

/**
 * Captures the current chown call count.
 *
 * @returns The call count.
 */
export const chownMark = function chownMark(): number {
  return chownRuntime().chownCalls.length;
};

/**
 * Returns the chown calls recorded since a mark.
 *
 * @param mark - Call count before the run.
 * @returns The recorded calls.
 */
export const chownCallsSince = function chownCallsSince(mark: number): ChownCall[] {
  return chownRuntime().chownCalls.slice(mark);
};

/**
 * Asserts the single chown call recorded since a mark.
 *
 * @param mark - Chown call count before the run.
 * @param op - Expected chown variant.
 * @param target - Expected path.
 * @param uid - Expected owner.
 * @param gid - Expected group.
 */
export const expectChownCall = function expectChownCall(
  mark: number,
  op: 'chown' | 'lchown',
  target: string,
  uid: number,
  gid: number,
): void {
  expect(chownCallsSince(mark)).toEqual([
    {
      gid,
      op,
      path: target,
      uid,
    },
  ]);
};
