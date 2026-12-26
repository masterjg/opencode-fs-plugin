import { expect, it } from 'vitest';
import {
  BoundedConcurrencyController,
} from '../../../../src/core/runtime/concurrency/bounded-concurrency-controller.js';
import { BoundedLimiter } from '../../../../src/core/runtime/concurrency/bounded-limiter.js';
import type { Limiter } from '../../../../src/core/runtime/concurrency/limiter.js';
import { ONE } from '../../../../src/core/support/numbers/one.js';
import type { ParallelMapRequest } from '../../../../src/core/runtime/concurrency/parallel-map-request.js';
import { TEN } from '../../../../src/core/support/numbers/ten.js';
import { ZERO } from '../../../../src/core/support/numbers/zero.js';

it('runs sequential visitors in order and returns limiters', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(ONE + ONE);
  expect(controller.limit).toBe(ONE + ONE);
  expect(controller.createLimiter()).toBeInstanceOf(BoundedLimiter);
  const visited: number[] = [];
  await controller.eachSequential(
    [ONE + ONE, ONE],
    async (item: number, index: number): Promise<void> => {
      await Promise.resolve();
      const key: number = item * TEN;
      visited.push(key + index);
    },
  );
  expect(visited).toEqual([(ONE + ONE) * TEN, TEN + ONE]);
  const empty = async (): Promise<void> => await Promise.resolve();
  await controller.eachSequential([], empty);
});

it('maps items with bounded concurrency while preserving order', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(ONE + ONE);
  const items: readonly number[] = [
    ONE,
    ONE + ONE,
    ONE + ONE + ONE,
    ONE + ONE + ONE + ONE,
  ];
  let active: number = ZERO;
  let peak: number = ZERO;
  const request: ParallelMapRequest<number, number> = {
    items,
    mapper: async (item: number): Promise<number> => {
      active += ONE;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active -= ONE;
      return item * item;
    },
  };
  const results: number[] = await controller.map(request);
  expect(results).toEqual(items.map((item: number): number => item * item));
  expect(peak).toBe(ONE + ONE);
});

it('rejects when an operation is interrupted', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(ONE);
  const aborted = new AbortController();
  aborted.abort();
  const mapper = async (item: number): Promise<number> => await Promise.resolve(item);
  await expect(controller.map({
    items: [ONE],
    mapper,
    signal: aborted.signal,
  })).rejects.toMatchObject({ code: 'interrupted' });
  const running = new AbortController();
  await expect(controller.map({
    items: [ONE, ONE + ONE],
    mapper: async (): Promise<number> => {
      running.abort();
      return await Promise.resolve(ONE);
    },
    signal: running.signal,
  })).rejects.toMatchObject({ code: 'interrupted' });
  const limiter: Limiter = controller.createLimiter();
  await expect(controller.map({
    items: [],
    mapper,
  })).resolves.toEqual([]);
  expect(await limiter.run(async (): Promise<number> => await Promise.resolve(ONE))).toBe(ONE);
});

it('rejects invalid limits', (): void => {
  expect((): BoundedConcurrencyController => new BoundedConcurrencyController(ZERO)).toThrow('parallel limit');
});
