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
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';

export interface ChownCall {
  gid: number;
  op: 'chown' | 'lchown';
  path: string;
  uid: number;
}

type ChownRuntime = Runtime & { chownCalls: ChownCall[] };

/** Checks whether a runtime carries chown call recording. */
const isChownRuntime = (value: unknown): value is ChownRuntime => isRecord(value) && Array.isArray(value.chownCalls);

/** Throws when chown runtime recording is unavailable. */
const missingChownRuntime = (): ChownRuntime => {
  throw new Error('chown recorder runtime is unavailable');
};

/** Returns the active runtime with chown call recording. */
const chownRuntime: () => ChownRuntime = () => {
  const runtime: Runtime = getRuntime();
  return isChownRuntime(runtime) ? runtime : missingChownRuntime();
};

/** Wraps the current runtime's fs so chown calls are recorded per test. */
const withChownRecorder = async function withChownRecorder(runTest: () => Promise<void>): Promise<void> {
  const base: Runtime = getRuntime();
  const chownCalls: ChownCall[] = [];
  const wrapped: typeof fs = new Proxy(base.fs, {
    get: (target: DeepReadonly<typeof fs>, property: string | symbol): unknown => {
      if (property !== 'chown' && property !== 'lchown') {
        return Reflect.get(target, property);
      }
      return async (...args: readonly unknown[]): Promise<void> => {
        const call: ChownCall = {
          gid: Number(args[mv('magic2')]),
          op: property,
          path: stringOf(args[mv('magic0')], 'chown path'),
          uid: Number(args[mv('magic1')]),
        };
        chownCalls.push(call);
        const original: (...values: readonly unknown[]) => unknown = functionOf(base.fs[property]);
        await Promise.resolve(original(...args));
      };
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

/** Captures the current chown call count. */
export const chownMark = (): number => chownRuntime().chownCalls.length;

/** Returns the chown calls recorded since a mark. */
export const chownCallsSince = (mark: number): ChownCall[] => chownRuntime().chownCalls.slice(mark);

/** Asserts the single chown call recorded since a mark. */
export const expectChownCall = function expectChownCall(
  mark: number,
  operation: readonly [readonly ['chown' | 'lchown', string], readonly [number, number]],
): void {
  const [[op, target], [uid, gid]] = operation;
  const expected: ChownCall = {
    gid,
    op,
    path: target,
    uid,
  };
  expect(chownCallsSince(mark)).toEqual([expected]);
};
