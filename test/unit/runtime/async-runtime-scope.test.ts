import { expect, it } from 'vitest';
import { withRuntimeScopes } from '../../support/runtime/async-runtime-scope-support.js';

it('uses the fallback outside a scope and the override inside', async (): Promise<void> => {
  await withRuntimeScopes(async (fixture): Promise<void> => {
    const {
      alternate,
      fallback,
      scope,
    } = fixture;
    expect(scope.current()).toBe(fallback);
    expect(scope.run(alternate, (): unknown => scope.current())).toBe(alternate);
    expect(scope.current()).toBe(fallback);
    await scope.run(alternate, async (): Promise<void> => {
      await Promise.resolve();
      expect(scope.current()).toBe(alternate);
    });
    expect(scope.current()).toBe(fallback);
  });
});
