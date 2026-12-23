import * as os from 'node:os';
import {
  autoConcurrency,
  clampConcurrency,
  createLimiter,
} from '../../src/core/parallel.js';
import {
  magic0,
  magic1,
  magic1p5,
  magic2,
  magic3,
  magic4,
  magic5,
  magic6,
} from '../magic-numbers.js';
import {
  settle,
  tracker,
  type Tracker,
} from './parallel-tracker.js';
import { expect } from 'vitest';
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

const ROWS: readonly (readonly [string, () => void | Promise<void>])[] = [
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
    'limits work through a shared gate',
    async (): Promise<void> => {
      const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(magic2);
      const probe: Tracker = tracker();
      await Promise.all(
        VALUES.map(
          async (value: number): Promise<number> => await gate(
            async (): Promise<number> => await probe.run(
              async (): Promise<number> => {
                await settle();
                return value;
              },
            ),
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

export const ENV_GATE_CASES = ROWS;
