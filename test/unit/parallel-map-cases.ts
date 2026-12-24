import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  PARALLEL_VALUES,
  settle,
  tracker,
  type Tracker,
} from './parallel-tracker.js';
import { row, type Row } from './format-row-types.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { mapLimit } from '../../src/core/parallel.js';

const VALUES: readonly number[] = PARALLEL_VALUES;

const constant = (value: number): () => Promise<number> => async (): Promise<number> => await Promise.resolve(value);

const failOnTwo = async (value: number): Promise<number> => {
  await Promise.resolve();
  if (value === TWO) {
    throw new Error('boom');
  }
  const resolved: number = await Promise.resolve(value);
  return resolved;
};

const ROWS: Row[] = [
  ['maps in order with bounded concurrency', async (): Promise<void> => {
    const gate: Tracker = tracker();
    const doubled: number[] = await mapLimit(
      VALUES,
      TWO,
      async (value: number): Promise<number> => await gate.run(async (): Promise<number> => {
        await settle();
        return value * TWO;
      }),
    );
    const doubledExpected: number[] = VALUES.map((value: number): number => value * TWO);
    expect(doubled).toEqual(doubledExpected);
    expect(gate.peak() <= TWO).toBe(true);
  }],
  row('returns an empty result without scheduling', async (): Promise<void> => {
    expect(await mapLimit(
      [],
      TWO,
      constant(ONE),
    )).toEqual([]);
  }),
  row('rejects invalid limits', async (): Promise<void> => {
    await expect(mapLimit(
      [ONE],
      ZERO,
      constant(ONE),
    )).rejects.toThrow(FsError);
  }),
  row('stops on the first task failure', async (): Promise<void> => {
    await expect(mapLimit(
      [
        ONE,
        TWO,
        THREE,
      ],
      TWO,
      failOnTwo,
    )).rejects.toThrow('boom');
  }),
  row('wraps a non-Error task rejection in an Error', async () => {
    const rejected: PromiseWithResolvers<never> = Promise.withResolvers<never>();
    rejected.reject('boom');
    await expect(mapLimit(
      [ONE],
      ONE,
      async (): Promise<never> => await rejected.promise,
    )).rejects.toThrow('boom');
  }),
  row('stops when the signal aborts', async (): Promise<void> => {
    const stop: AbortController = new AbortController();
    stop.abort();
    await expect(mapLimit(
      [ONE, TWO],
      ONE,
      constant(ONE),
      stop.signal,
    )).rejects.toMatchObject({ code: 'interrupted' });
  }),
];

export const MAP_CASES = ROWS;
