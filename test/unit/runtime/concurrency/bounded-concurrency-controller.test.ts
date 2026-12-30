import { expect, it } from 'vitest';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { BoundedLimiter } from '@/core/runtime/concurrency/bounded-limiter.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Limiter } from '@/core/runtime/concurrency/limiter.js';
import type { ParallelMapRequest } from '@/core/runtime/concurrency/parallel-map-request.js';

const PAIR_CONCURRENCY_LIMIT = 2;

const SINGLE_CONCURRENCY_LIMIT = 1;

const INVALID_ZERO_CONCURRENCY = 0;

const TASK_COUNT_STEP = 1;

const WEIGHT_FACTOR = 10;

const FIRST_ITEM_VALUE = 1;

const SECOND_ITEM_VALUE = 2;

const THIRD_ITEM_VALUE = 3;

const FOURTH_ITEM_VALUE = 4;

it('runs sequential visitors in order and returns limiters', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(PAIR_CONCURRENCY_LIMIT);
  expect(controller.limit).toBe(PAIR_CONCURRENCY_LIMIT);
  expect(controller.createLimiter()).toBeInstanceOf(BoundedLimiter);
  const visited: number[] = [];
  await controller.eachSequential(
    [SECOND_ITEM_VALUE, FIRST_ITEM_VALUE],
    async (item: number, index: number): Promise<void> => {
      await Promise.resolve();
      const key: number = item * WEIGHT_FACTOR;
      visited.push(key + index);
    },
  );
  expect(visited).toEqual([SECOND_ITEM_VALUE * WEIGHT_FACTOR, WEIGHT_FACTOR + FIRST_ITEM_VALUE]);

  /**
   * Handles the empty operation.
   */
  const empty = async (): Promise<void> => await Promise.resolve();
  await controller.eachSequential([], empty);
});

it('maps items with bounded concurrency while preserving order', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(PAIR_CONCURRENCY_LIMIT);
  const items: readonly number[] = [
    FIRST_ITEM_VALUE,
    SECOND_ITEM_VALUE,
    THIRD_ITEM_VALUE,
    FOURTH_ITEM_VALUE,
  ];
  let active: number = CollectionSizes.empty;
  let peak: number = CollectionSizes.empty;
  const request: ParallelMapRequest<number, number> = {
    items,

    /**
     * Handles the mapper operation.
     *
     * @param item The item input.
     * @returns The resulting value.
     */
    mapper: async (item: number): Promise<number> => {
      active += TASK_COUNT_STEP;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active -= TASK_COUNT_STEP;
      return item * item;
    },
  };
  const results: number[] = await controller.map(request);
  expect(results).toEqual(items.map((item: number): number => item * item));
  expect(peak).toBe(PAIR_CONCURRENCY_LIMIT);
});

it('rejects when an operation is interrupted', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(SINGLE_CONCURRENCY_LIMIT);
  const aborted = new AbortController();
  aborted.abort();

  /**
   * Handles the mapper operation.
   *
   * @param item The item input.
   * @returns The resulting value.
   */
  const mapper = async (item: number): Promise<number> => await Promise.resolve(item);
  await expect(controller.map({
    items: [FIRST_ITEM_VALUE],
    mapper,
    signal: aborted.signal,
  })).rejects.toMatchObject({ code: 'interrupted' });
  const running = new AbortController();
  await expect(controller.map({
    items: [FIRST_ITEM_VALUE, SECOND_ITEM_VALUE],

    /**
     * Handles the mapper operation.
     *
     * @returns The resulting value.
     */
    mapper: async (): Promise<number> => {
      running.abort();
      return await Promise.resolve(FIRST_ITEM_VALUE);
    },
    signal: running.signal,
  })).rejects.toMatchObject({ code: 'interrupted' });
  const limiter: Limiter = controller.createLimiter();
  await expect(controller.map({
    items: [],
    mapper,
  })).resolves.toEqual([]);
  expect(await limiter.run(async (): Promise<number> => await Promise.resolve(FIRST_ITEM_VALUE)))
    .toBe(FIRST_ITEM_VALUE);
});

it('rejects invalid limits', (): void => {
  expect((): BoundedConcurrencyController => new BoundedConcurrencyController(INVALID_ZERO_CONCURRENCY))
    .toThrow('parallel limit');
});
