import {
  magic0,
  magic1,
  magic10,
  magic12,
  magic2,
  magic3,
  magic4,
  magic5,
  magic6,
  magic8,
} from '../magic-numbers.js';
import {
  settle,
  tracker,
  type Tracker,
} from './parallel-tracker.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { mapLimit } from '../../src/core/parallel.js';

const VALUES: readonly number[] = Object.freeze([
  magic1,
  magic2,
  magic3,
  magic4,
  magic5,
  magic6,
]);

const ROWS: readonly (readonly [string, () => void | Promise<void>])[] = [
  [
    'maps in order with bounded concurrency',
    async (): Promise<void> => {
      const gate: Tracker = tracker();
      const doubled: number[] = await mapLimit(
        VALUES,
        magic2,
        async (value: number): Promise<number> => await gate.run(async (): Promise<number> => {
          await settle();
          return value * magic2;
        }),
      );
      expect(doubled).toEqual([
        magic2,
        magic4,
        magic6,
        magic8,
        magic10,
        magic12,
      ]);
      expect(gate.peak() <= magic2).toBe(true);
    },
  ],
  [
    'returns an empty result without scheduling',
    async (): Promise<void> => {
      expect(
        await mapLimit([], magic2, async (): Promise<number> => {
          await Promise.resolve();
          return magic1;
        }),
      ).toEqual([]);
    },
  ],
  [
    'rejects invalid limits',
    async (): Promise<void> => {
      await expect(
        mapLimit([magic1], magic0, async (): Promise<number> => {
          await Promise.resolve();
          return magic1;
        }),
      ).rejects.toThrow(FsError);
    },
  ],
  [
    'stops on the first task failure',
    async (): Promise<void> => {
      const fail: (value: number) => Promise<number> = async (value: number): Promise<number> => {
        await Promise.resolve();
        if (value === magic2) {
          throw new Error('boom');
        }
        return value;
      };
      await expect(mapLimit(
        [
          magic1,
          magic2,
          magic3,
        ],
        magic2,
        fail,
      )).rejects.toThrow('boom');
    },
  ],
  [
    'wraps a non-Error task rejection in an Error',
    async (): Promise<void> => {
      const rejected: PromiseWithResolvers<never> = Promise.withResolvers<never>();
      rejected.reject('boom');
      await expect(mapLimit(
        [magic1],
        magic1,
        async (): Promise<never> => await rejected.promise,
      )).rejects.toThrow(
        'boom',
      );
    },
  ],
  [
    'stops when the signal aborts',
    async (): Promise<void> => {
      const stop: AbortController = new AbortController();
      stop.abort();
      await expect(
        mapLimit(
          [magic1, magic2],
          magic1,
          async (value: number): Promise<number> => {
            await Promise.resolve();
            return value;
          },
          stop.signal,
        ),
      ).rejects.toMatchObject({ code: 'interrupted' });
    },
  ],
];

export const MAP_CASES = ROWS;
