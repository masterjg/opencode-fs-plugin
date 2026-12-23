import * as os from 'node:os';
import {
  autoConcurrency,
  clampConcurrency,
  createLimiter,
  mapLimit,
} from '../../src/core/parallel.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic10,
  magic12,
  magic1p5,
  magic2,
  magic3,
  magic4,
  magic5,
  magic6,
  magic8,
} from '../magic-numbers.js';
import { FsError } from '../../src/core/errors.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeEnv } from '../setup-runtime.js';

const VALUES: readonly number[] = Object.freeze([
  magic1,
  magic2,
  magic3,
  magic4,
  magic5,
  magic6,
]);

/** A task gate that records how many tasks overlap. */
interface Tracker {

  /** Returns the highest number of overlapping tasks. */
  readonly peak: () => number;

  /** Runs one task inside the tracked slot. */
  readonly run: <T>(work: () => Promise<T>) => Promise<T>;
}

/**
 * Waits long enough for overlapping tasks to be observed.
 *
 * @returns Nothing.
 */
const settle = async function settle(): Promise<void> {
  await new Promise<void>((resolve: () => void): void => {
    setTimeout(resolve, magic2);
  });
};

/**
 * Creates a gate that tracks the number of overlapping tasks.
 *
 * @returns The tracking gate.
 */
const tracker = function tracker(): Tracker {
  let busy: number = 0;
  let highest: number = 0;

  /**
   * Runs one task inside the tracked slot.
   *
   * @param work - The task to run.
   * @returns The task result.
   */
  const run: <T>(work: () => Promise<T>) => Promise<T> = async <T>(work: () => Promise<T>): Promise<T> => {
    busy += magic1;
    highest = busy > highest ? busy : highest;
    try {
      return await work();
    } finally {
      busy -= magic1;
    }
  };
  return { peak: (): number => highest, run };
};

const CASES: readonly (readonly [string, () => void | Promise<void>])[] = [
  [
    'defaults to the available core count',
    (): void => {
      const env: NodeJS.ProcessEnv = runtimeEnv();
      delete env.OPENCODE_FS_CONCURRENCY;
      expect(autoConcurrency()).toBe(Math.max(magic1, os.availableParallelism()));
    },
  ],
  [
    'reads a valid environment override',
    (): void => {
      runtimeEnv().OPENCODE_FS_CONCURRENCY = '3';
      expect(autoConcurrency()).toBe(magic3);
    },
  ],
  [
    'ignores invalid environment overrides',
    (): void => {
      const env: NodeJS.ProcessEnv = runtimeEnv();
      for (const value of ['0', 'nope']) {
        env.OPENCODE_FS_CONCURRENCY = value;
        expect(autoConcurrency()).toBeGreaterThanOrEqual(magic1);
      }
    },
  ],
  [
    'clamps explicit concurrency',
    (): void => {
      expect(clampConcurrency(NO_VALUE)).toBe(autoConcurrency());
      expect(clampConcurrency(magic2)).toBe(magic2);
      for (const value of [magic0, magic1p5]) {
        expect((): number => clampConcurrency(value)).toThrow(FsError);
      }
    },
  ],
  [
    'maps in order with bounded concurrency',
    async (): Promise<void> => {
      const gate: Tracker = tracker();
      const doubled: number[] = await mapLimit(
        VALUES,
        magic2,
        async (value: number): Promise<number> =>
          await gate.run(async (): Promise<number> => {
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
      /**
       * Fails when the value is two.
       *
       * @param value - The task value.
       * @returns The value unchanged.
       */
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
  [
    'limits work through a shared gate',
    async (): Promise<void> => {
      const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(magic2);
      const probe: Tracker = tracker();
      await Promise.all(
        VALUES.map(
          async (value: number): Promise<number> =>
            await gate(
              async (): Promise<number> =>
                await probe.run(async (): Promise<number> => {
                  await settle();
                  return value;
                }),
            ),
        ),
      );
      expect(probe.peak()).toBeLessThanOrEqual(magic2);
    },
  ],
  [
    'validates the gate limit and releases after failures',
    async (): Promise<void> => {
      expect((): <T>(fn: () => Promise<T>) => Promise<T> => createLimiter(magic0)).toThrow(FsError);
      const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(magic1);
      await expect(
        gate(async (): Promise<number> => {
          await Promise.resolve();
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      expect(
        await gate(async (): Promise<number> => {
          await Promise.resolve();
          return magic1;
        }),
      ).toBe(magic1);
    },
  ],
];

const SUITE: string = 'parallel helpers';

describe(SUITE, (): void => {
  for (const row of CASES) {
    it(row[magic0], row[magic1]);
  }
});
