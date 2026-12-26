import {
  CONCURRENCY_ENV,
  defaultConcurrencyLimit,
  INVALID_ENV_VALUES,
  INVALID_EXPLICIT_VALUES,
} from '../../../support/runtime/concurrency-support.js';
import { expect, it } from 'vitest';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { withTestRuntime } from '../../../support/with-test-runtime.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('resolves automatic and explicit concurrency limits', async (): Promise<void> => {
  await withTestRuntime(async (fallback): Promise<void> => {
    await withTestRuntime((configured): void => {
      const resolver = new EnvironmentConcurrencyResolver(fallback);
      const explicit = new EnvironmentConcurrencyResolver(configured);
      expect(resolver.auto()).toBe(defaultConcurrencyLimit());
      expect(explicit.auto()).toBe(TEN);
      expect(resolver.resolve(NO_VALUE)).toBe(resolver.auto());
      expect(resolver.resolve(TEN)).toBe(TEN);
    }, { [CONCURRENCY_ENV]: String(TEN) });
  });
});

it('falls back when the environment concurrency is invalid', async (): Promise<void> => {
  await Promise.all(INVALID_ENV_VALUES.map(async (value: string): Promise<void> => {
    await withTestRuntime((runtime): void => {
      const resolver = new EnvironmentConcurrencyResolver(runtime);
      expect(resolver.auto()).toBe(defaultConcurrencyLimit());
    }, { [CONCURRENCY_ENV]: value });
  }));
});

it('rejects invalid explicit concurrency values', async (): Promise<void> => {
  await withTestRuntime((runtime): void => {
    const resolver = new EnvironmentConcurrencyResolver(runtime);
    for (const value of INVALID_EXPLICIT_VALUES) {
      expect((): number => resolver.resolve(value)).toThrow(FsError);
    }
    expect((): number => resolver.resolve(ZERO)).toThrow('concurrency must be a positive integer.');
  });
});
