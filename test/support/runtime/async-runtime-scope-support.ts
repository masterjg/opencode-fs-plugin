import { AsyncRuntimeScope } from '@/core/runtime/async-runtime-scope.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { TestRuntime } from '@support/test-runtime.js';

/** Fixture containing two scoped runtimes and the scope under test. */
export interface RuntimeScopeFixture {
  readonly alternate: TestRuntime;
  readonly fallback: TestRuntime;
  readonly scope: AsyncRuntimeScope;
}

/** Runs a scope test with fallback and alternate runtimes and disposes both. */
export const withRuntimeScopes = async function withRuntimeScopes(
  run: (fixture: Ro<RuntimeScopeFixture>) => Promise<void>,
): Promise<void> {
  const fallback = new TestRuntime({ scope: 'fallback' });
  const alternate = new TestRuntime({ scope: 'alternate' });
  try {
    await run({
      alternate,
      fallback,
      scope: new AsyncRuntimeScope(fallback),
    });
  } finally {
    await fallback.dispose();
    await alternate.dispose();
  }
};
