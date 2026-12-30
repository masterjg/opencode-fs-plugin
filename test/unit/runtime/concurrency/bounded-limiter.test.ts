import { expect, it } from 'vitest';
import { BoundedLimiter } from '@/core/runtime/concurrency/bounded-limiter.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';

const SERIAL_CONCURRENCY_LIMIT = 1;

const FIRST_TASK_VALUE = 1;

const SECOND_TASK_VALUE = 10;

const INVALID_ZERO_CONCURRENCY = 0;

const FRACTIONAL_LIMIT_NUMERATOR = 10;

const FRACTIONAL_LIMIT_DENOMINATOR = 3;

const FRACTIONAL_CONCURRENCY_LIMIT = FRACTIONAL_LIMIT_NUMERATOR / FRACTIONAL_LIMIT_DENOMINATOR;

it('runs tasks FIFO at the configured concurrency', async (): Promise<void> => {
  const limiter = new BoundedLimiter(SERIAL_CONCURRENCY_LIMIT);
  const events: string[] = [];

  /**
   * Handles the release operation.
   */
  let release: () => void = (): void => NO_VALUE;
  const firstGate: Promise<void> = new Promise((resolve: () => void): void => {
    release = resolve;
  });
  const first: Promise<number> = limiter.run(async (): Promise<number> => {
    events.push('first:start');
    await firstGate;
    events.push('first:end');
    return FIRST_TASK_VALUE;
  });
  const second: Promise<number> = limiter.run(async (): Promise<number> => {
    events.push('second');
    await Promise.resolve();
    return SECOND_TASK_VALUE;
  });
  await Promise.resolve();
  expect(events).toEqual(['first:start']);
  release();
  await expect(first).resolves.toBe(FIRST_TASK_VALUE);
  await expect(second).resolves.toBe(SECOND_TASK_VALUE);
  expect(events).toEqual([
    'first:start',
    'first:end',
    'second',
  ]);
});

it('releases the slot after a task rejects', async (): Promise<void> => {
  const limiter = new BoundedLimiter(SERIAL_CONCURRENCY_LIMIT);

  /**
   * Handles the failing operation.
   */
  const failing = async (): Promise<never> => {
    await Promise.resolve();
    throw new FsError('fail', 'io');
  };
  await expect(limiter.run(failing)).rejects.toMatchObject({ code: 'io' });

  /**
   * Handles the next task operation.
   *
   * @returns The resulting value.
   */
  const nextTask = async (): Promise<number> => await Promise.resolve(SECOND_TASK_VALUE);
  await expect(limiter.run(nextTask)).resolves.toBe(SECOND_TASK_VALUE);
});

it('rejects invalid limits', (): void => {
  expect((): BoundedLimiter => new BoundedLimiter(INVALID_ZERO_CONCURRENCY)).toThrow(FsError);
  expect(
    (): BoundedLimiter => new BoundedLimiter(FRACTIONAL_CONCURRENCY_LIMIT),
  ).toThrow(FsError);
  expect((): BoundedLimiter => new BoundedLimiter(-SERIAL_CONCURRENCY_LIMIT))
    .toThrow('parallel limit must be a positive integer.');
});
