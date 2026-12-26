import * as os from 'node:os';
import {
  autoConcurrency,
  clampConcurrency,
  createLimiter,
} from '../../src/core/parallel.js';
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
import { NO_VALUE } from '../../src/core/absent.js';
import { NUMBER_1_5 } from '../numbers.js';
import { runtimeEnv } from '../setup-runtime.js';

const VALUES: readonly number[] = PARALLEL_VALUES;

const limitCase = async function limitCase(): Promise<void> {
  const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(TWO);
  const probe: Tracker = tracker();
  await Promise.all(VALUES.map(async (value: number): Promise<number> => await gate(
    async (): Promise<number> => await probe.run(async (): Promise<number> => {
      await settle();
      return value;
    }),
  )));
  expect(probe.peak()).toBeLessThanOrEqual(TWO);
};

const gateErrorsCase = async (): Promise<void> => {
  expect((): <T>(fn: () => Promise<T>) => Promise<T> => createLimiter(ZERO)).toThrow(FsError);
  const gate = createLimiter(ONE);
  await expect(gate(async (): Promise<number> => {
    await Promise.resolve();
    throw new Error('boom');
  })).rejects.toThrow('boom');
  expect(await gate(async (): Promise<number> => await Promise.resolve(ONE))).toBe(ONE);
};

const clampCase = (): void => {
  expect([clampConcurrency(NO_VALUE), clampConcurrency(TWO)]).toEqual([autoConcurrency(), TWO]);
  [ZERO, NUMBER_1_5].forEach((value: number): void => {
    expect((): number => clampConcurrency(value)).toThrow(FsError);
  });
};

const ROWS: readonly Row[] = [
  row('defaults to the available core count', (): void => {
    const env: NodeJS.ProcessEnv = runtimeEnv();
    delete env.OPENCODE_FS_CONCURRENCY;
    expect(autoConcurrency()).toBe(Math.max(ONE, os.availableParallelism()));
  }),
  row('reads a valid environment override', (): void => {
    runtimeEnv().OPENCODE_FS_CONCURRENCY = '3';
    expect(autoConcurrency()).toBe(THREE);
  }),
  row('ignores invalid environment overrides', (): void => {
    const env: NodeJS.ProcessEnv = runtimeEnv();
    for (const value of ['0', 'nope']) {
      env.OPENCODE_FS_CONCURRENCY = value;
      expect(autoConcurrency()).toBeGreaterThanOrEqual(ONE);
    }
  }),
  row('clamps explicit concurrency', clampCase),
  row('limits work through a shared gate', limitCase),
  row('validates the gate limit and releases after failures', gateErrorsCase),
];

export const ENV_GATE_CASES = ROWS;
