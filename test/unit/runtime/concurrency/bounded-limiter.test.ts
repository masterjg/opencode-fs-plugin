import { expect, it } from 'vitest';
import { BoundedLimiter } from '@/core/runtime/concurrency/bounded-limiter.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('runs tasks FIFO at the configured concurrency', async (): Promise<void> => {
  const limiter = new BoundedLimiter(ONE);
  const events: string[] = [];
  let release: () => void = (): void => NO_VALUE;
  const firstGate: Promise<void> = new Promise((resolve: () => void): void => {
    release = resolve;
  });
  const first: Promise<number> = limiter.run(async (): Promise<number> => {
    events.push('first:start');
    await firstGate;
    events.push('first:end');
    return ONE;
  });
  const second: Promise<number> = limiter.run(async (): Promise<number> => {
    events.push('second');
    await Promise.resolve();
    return TEN;
  });
  await Promise.resolve();
  expect(events).toEqual(['first:start']);
  release();
  await expect(first).resolves.toBe(ONE);
  await expect(second).resolves.toBe(TEN);
  expect(events).toEqual([
    'first:start',
    'first:end',
    'second',
  ]);
});

it('releases the slot after a task rejects', async (): Promise<void> => {
  const limiter = new BoundedLimiter(ONE);
  const failing = async (): Promise<never> => {
    await Promise.resolve();
    throw new FsError('fail', 'io');
  };
  await expect(limiter.run(failing)).rejects.toMatchObject({ code: 'io' });
  const next = async (): Promise<number> => await Promise.resolve(TEN);
  await expect(limiter.run(next)).resolves.toBe(TEN);
});

it('rejects invalid limits', (): void => {
  expect((): BoundedLimiter => new BoundedLimiter(ZERO)).toThrow(FsError);
  expect((): BoundedLimiter => new BoundedLimiter(TEN / (ONE + ONE + ONE))).toThrow(FsError);
  expect((): BoundedLimiter => new BoundedLimiter(-ONE)).toThrow('parallel limit must be a positive integer.');
});
