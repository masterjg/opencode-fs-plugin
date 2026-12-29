import { expect, it } from 'vitest';
import { BoundedLimiter } from '@/core/runtime/concurrency/bounded-limiter.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { Values } from '@/core/support/numbers/values.js';

it('runs tasks FIFO at the configured concurrency', async (): Promise<void> => {
  const limiter = new BoundedLimiter(Digits.one);
  const events: string[] = [];
  let release: () => void = (): void => NO_VALUE;
  const firstGate: Promise<void> = new Promise((resolve: () => void): void => {
    release = resolve;
  });
  const first: Promise<number> = limiter.run(async (): Promise<number> => {
    events.push('first:start');
    await firstGate;
    events.push('first:end');
    return Digits.one;
  });
  const second: Promise<number> = limiter.run(async (): Promise<number> => {
    events.push('second');
    await Promise.resolve();
    return Values.ten;
  });
  await Promise.resolve();
  expect(events).toEqual(['first:start']);
  release();
  await expect(first).resolves.toBe(Digits.one);
  await expect(second).resolves.toBe(Values.ten);
  expect(events).toEqual([
    'first:start',
    'first:end',
    'second',
  ]);
});

it('releases the slot after a task rejects', async (): Promise<void> => {
  const limiter = new BoundedLimiter(Digits.one);
  const failing = async (): Promise<never> => {
    await Promise.resolve();
    throw new FsError('fail', 'io');
  };
  await expect(limiter.run(failing)).rejects.toMatchObject({ code: 'io' });
  const next = async (): Promise<number> => await Promise.resolve(Values.ten);
  await expect(limiter.run(next)).resolves.toBe(Values.ten);
});

it('rejects invalid limits', (): void => {
  expect((): BoundedLimiter => new BoundedLimiter(Digits.zero)).toThrow(FsError);
  expect(
    (): BoundedLimiter => new BoundedLimiter(
      Values.ten / (Digits.one + Digits.one + Digits.one),
    ),
  ).toThrow(FsError);
  expect((): BoundedLimiter => new BoundedLimiter(-Digits.one)).toThrow('parallel limit must be a positive integer.');
});
