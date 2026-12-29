import { expect, it } from 'vitest';
import { concurrencySupport } from '@support/runtime/concurrency-support.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const CONFIGURED_CONCURRENCY = 10;
const INVALID_ZERO_CONCURRENCY = 0;

it('resolves automatic and explicit concurrency limits', async (): Promise<void> => {
  await withTestRuntime(async (fallback): Promise<void> => {
    await withTestRuntime((configured): void => {
      const resolver = new EnvironmentConcurrencyResolver(fallback);
      const explicit = new EnvironmentConcurrencyResolver(configured);
      expect(resolver.auto()).toBe(concurrencySupport.defaultConcurrencyLimit());
      expect(explicit.auto()).toBe(CONFIGURED_CONCURRENCY);
      expect(resolver.resolve(NO_VALUE)).toBe(resolver.auto());
      expect(resolver.resolve(CONFIGURED_CONCURRENCY)).toBe(CONFIGURED_CONCURRENCY);
    }, { [concurrencySupport.concurrencyEnv]: String(CONFIGURED_CONCURRENCY) });
  });
});

it('falls back when the environment concurrency is invalid', async (): Promise<void> => {
  await Promise.all(concurrencySupport.invalidEnvValues.map(async (value: string): Promise<void> => {
    await withTestRuntime((runtime): void => {
      const resolver = new EnvironmentConcurrencyResolver(runtime);
      expect(resolver.auto()).toBe(concurrencySupport.defaultConcurrencyLimit());
    }, { [concurrencySupport.concurrencyEnv]: value });
  }));
});

it('rejects invalid explicit concurrency values', async (): Promise<void> => {
  await withTestRuntime((runtime): void => {
    const resolver = new EnvironmentConcurrencyResolver(runtime);
    for (const value of concurrencySupport.invalidExplicitValues) {
      expect((): number => resolver.resolve(value)).toThrow(FsError);
    }
    expect((): number => resolver.resolve(INVALID_ZERO_CONCURRENCY))
      .toThrow('concurrency must be a positive integer.');
  });
});
