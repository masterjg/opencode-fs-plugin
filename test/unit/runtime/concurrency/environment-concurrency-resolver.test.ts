import { expect, it } from 'vitest';
import { concurrencySupport } from '@support/runtime/concurrency-support.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { Values } from '@/core/support/numbers/values.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

it('resolves automatic and explicit concurrency limits', async (): Promise<void> => {
  await withTestRuntime(async (fallback): Promise<void> => {
    await withTestRuntime((configured): void => {
      const resolver = new EnvironmentConcurrencyResolver(fallback);
      const explicit = new EnvironmentConcurrencyResolver(configured);
      expect(resolver.auto()).toBe(concurrencySupport.defaultConcurrencyLimit());
      expect(explicit.auto()).toBe(Values.ten);
      expect(resolver.resolve(NO_VALUE)).toBe(resolver.auto());
      expect(resolver.resolve(Values.ten)).toBe(Values.ten);
    }, { [concurrencySupport.concurrencyEnv]: String(Values.ten) });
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
    expect((): number => resolver.resolve(Digits.zero)).toThrow('concurrency must be a positive integer.');
  });
});
