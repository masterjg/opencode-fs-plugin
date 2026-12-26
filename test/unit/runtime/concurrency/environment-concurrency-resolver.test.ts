import * as os from 'node:os';
import { expect, it } from 'vitest';
import {
  EnvironmentConcurrencyResolver,
} from '../../../../src/core/runtime/concurrency/environment-concurrency-resolver.js';
import { FsError } from '../../../../src/core/support/errors/fs-error.js';
import { NO_VALUE } from '../../../../src/core/support/absent/no-value.js';
import { ONE } from '../../../../src/core/support/numbers/one.js';
import { TEN } from '../../../../src/core/support/numbers/ten.js';
import { TestRuntime } from '../../../support/test-runtime.js';
import { ZERO } from '../../../../src/core/support/numbers/zero.js';

const CONCURRENCY_ENV = 'OPENCODE_FS_CONCURRENCY';
const fallbackLimit = function fallbackLimit(): number {
  return Math.max(ONE, os.availableParallelism());
};

it('resolves automatic and explicit concurrency limits', async (): Promise<void> => {
  const fallback = new TestRuntime();
  const configured = new TestRuntime({ [CONCURRENCY_ENV]: String(TEN) });
  const resolver = new EnvironmentConcurrencyResolver(fallback);
  const explicit = new EnvironmentConcurrencyResolver(configured);
  try {
    expect(resolver.auto()).toBe(fallbackLimit());
    expect(explicit.auto()).toBe(TEN);
    expect(resolver.resolve(NO_VALUE)).toBe(resolver.auto());
    expect(resolver.resolve(TEN)).toBe(TEN);
  } finally {
    await fallback.dispose();
    await configured.dispose();
  }
});

it('falls back when the environment concurrency is invalid', async (): Promise<void> => {
  const runtime = new TestRuntime();
  try {
    const values: readonly string[] = [
      String(ZERO),
      String(-ONE),
      'abc',
      '1.5',
    ];
    for (const value of values) {
      const resolver = new EnvironmentConcurrencyResolver(
        new TestRuntime({ [CONCURRENCY_ENV]: value }),
      );
      expect(resolver.auto()).toBe(fallbackLimit());
    }
  } finally {
    await runtime.dispose();
  }
});

it('rejects invalid explicit concurrency values', async (): Promise<void> => {
  const runtime = new TestRuntime();
  const resolver = new EnvironmentConcurrencyResolver(runtime);
  try {
    const values: readonly unknown[] = [
      ZERO,
      -ONE,
      TEN / (ONE + ONE + ONE),
      String(TEN),
      null,
    ];
    for (const value of values) {
      expect((): number => resolver.resolve(value)).toThrow(FsError);
    }
    expect((): number => resolver.resolve(ZERO)).toThrow('concurrency must be a positive integer.');
  } finally {
    await runtime.dispose();
  }
});
