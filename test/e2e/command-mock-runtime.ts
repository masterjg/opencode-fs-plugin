import { getRuntime, withRuntime } from '../../src/core/runtime.js';
import { aroundEach } from 'vitest';
import type { DeepReadonly } from '../../src/core/readonly.js';

type TestBody = () => Promise<void>;

interface PermissionHolder {
  readonly context: {
    readonly permission: {
      assert: (request: never) => Promise<void> | void;
    };
  };
}

/**
 * Registers per-test runtime fields around each test.
 *
 * @param extra - Factory for the extra runtime fields.
 */
export const aroundRuntime = function aroundRuntime(extra: () => object): void {
  aroundEach(async (runTest: TestBody): Promise<void> => {
    const runtime = { ...getRuntime(), ...extra() };
    await withRuntime(runtime, runTest);
  });
};

/**
 * Replaces a harness permission assertion with a denial.
 *
 * @param holder - Harness carrying the permission surface.
 */
export const denyAllPermission = function denyAllPermission(holder: DeepReadonly<PermissionHolder>): void {
  Object.assign(holder.context.permission, {
    assert: async (): Promise<never> => {
      await Promise.resolve();
      throw new Error('permission denied by test');
    },
  });
};
