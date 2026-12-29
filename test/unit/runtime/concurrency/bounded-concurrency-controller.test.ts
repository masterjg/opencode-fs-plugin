import { expect, it } from 'vitest';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { BoundedLimiter } from '@/core/runtime/concurrency/bounded-limiter.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Limiter } from '@/core/runtime/concurrency/limiter.js';
import type { ParallelMapRequest } from '@/core/runtime/concurrency/parallel-map-request.js';
import { Values } from '@/core/support/numbers/values.js';

it('runs sequential visitors in order and returns limiters', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(Digits.one + Digits.one);
  expect(controller.limit).toBe(Digits.one + Digits.one);
  expect(controller.createLimiter()).toBeInstanceOf(BoundedLimiter);
  const visited: number[] = [];
  await controller.eachSequential(
    [Digits.one + Digits.one, Digits.one],
    async (item: number, index: number): Promise<void> => {
      await Promise.resolve();
      const key: number = item * Values.ten;
      visited.push(key + index);
    },
  );
  expect(visited).toEqual([(Digits.one + Digits.one) * Values.ten, Values.ten + Digits.one]);
  const empty = async (): Promise<void> => await Promise.resolve();
  await controller.eachSequential([], empty);
});

it('maps items with bounded concurrency while preserving order', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(Digits.one + Digits.one);
  const items: readonly number[] = [
    Digits.one,
    Digits.one + Digits.one,
    Digits.one + Digits.one + Digits.one,
    Digits.one + Digits.one + Digits.one + Digits.one,
  ];
  let active: number = Digits.zero;
  let peak: number = Digits.zero;
  const request: ParallelMapRequest<number, number> = {
    items,
    mapper: async (item: number): Promise<number> => {
      active += Digits.one;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active -= Digits.one;
      return item * item;
    },
  };
  const results: number[] = await controller.map(request);
  expect(results).toEqual(items.map((item: number): number => item * item));
  expect(peak).toBe(Digits.one + Digits.one);
});

it('rejects when an operation is interrupted', async (): Promise<void> => {
  const controller = new BoundedConcurrencyController(Digits.one);
  const aborted = new AbortController();
  aborted.abort();
  const mapper = async (item: number): Promise<number> => await Promise.resolve(item);
  await expect(controller.map({
    items: [Digits.one],
    mapper,
    signal: aborted.signal,
  })).rejects.toMatchObject({ code: 'interrupted' });
  const running = new AbortController();
  await expect(controller.map({
    items: [Digits.one, Digits.one + Digits.one],
    mapper: async (): Promise<number> => {
      running.abort();
      return await Promise.resolve(Digits.one);
    },
    signal: running.signal,
  })).rejects.toMatchObject({ code: 'interrupted' });
  const limiter: Limiter = controller.createLimiter();
  await expect(controller.map({
    items: [],
    mapper,
  })).resolves.toEqual([]);
  expect(await limiter.run(async (): Promise<number> => await Promise.resolve(Digits.one))).toBe(Digits.one);
});

it('rejects invalid limits', (): void => {
  expect((): BoundedConcurrencyController => new BoundedConcurrencyController(Digits.zero)).toThrow('parallel limit');
});
