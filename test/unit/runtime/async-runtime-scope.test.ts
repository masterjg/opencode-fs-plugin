import { expect, it } from 'vitest';
import { AsyncRuntimeScope } from '../../../src/core/runtime/async-runtime-scope.js';
import { TestRuntime } from '../../support/test-runtime.js';

it('uses the fallback outside a scope and the override inside', async (): Promise<void> => {
  const fallback = new TestRuntime({ scope: 'fallback' });
  const alternate = new TestRuntime({ scope: 'alternate' });
  const scope = new AsyncRuntimeScope(fallback);
  try {
    expect(scope.current()).toBe(fallback);
    expect(scope.run(alternate, (): unknown => scope.current())).toBe(alternate);
    expect(scope.current()).toBe(fallback);
    await scope.run(alternate, async (): Promise<void> => {
      await Promise.resolve();
      expect(scope.current()).toBe(alternate);
    });
    expect(scope.current()).toBe(fallback);
  } finally {
    await fallback.dispose();
    await alternate.dispose();
  }
});
