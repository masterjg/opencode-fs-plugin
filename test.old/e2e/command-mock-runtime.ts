import { getRuntime, withRuntime } from '../../src/core/runtime.js';
import { aroundEach } from 'vitest';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { isRecord } from '../values.js';

type TestBody = () => Promise<void>;

interface PermissionHolder {
  readonly context: {
    readonly permission: {
      assert: (request: never) => Promise<void> | void;
    };
  };
}

/** Reads one per-test mock state field from the active runtime. */
export const runtimeField = (key: string): unknown => {
  const runtime: unknown = getRuntime();
  if (isRecord(runtime)) {
    const value: unknown = { ...runtime }[key];
    if (value !== null && typeof value !== 'undefined') {
      return value;
    }
  }
  const message: string = isRecord(runtime)
    ? `mock runtime state ${key} is unavailable`
    : 'mock runtime is unavailable';
  throw new Error(message);
};

/** Registers per-test runtime fields around each test. */
export const aroundRuntime = (extra: () => object): void => {
  aroundEach(async (runTest: TestBody): Promise<void> => {
    const runtime = { ...getRuntime(), ...extra() };
    await withRuntime(runtime, runTest);
  });
};

/** Replaces a harness permission assertion with a denial. */
export const denyAllPermission = function denyAllPermission(holder: DeepReadonly<PermissionHolder>): void {
  Object.assign(holder.context.permission, {
    assert: async (): Promise<never> => {
      await Promise.resolve();
      throw new Error('permission denied by test');
    },
  });
};
