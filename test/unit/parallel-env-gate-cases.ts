import * as os from 'node:os';
import {
  autoConcurrency,
  clampConcurrency,
  createLimiter,
} from '../../src/core/parallel.js';
import {
  PARALLEL_VALUES,
  settle,
  tracker,
  type Tracker,
} from './parallel-tracker.js';
import { row, type Row } from './format-row-types.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeEnv } from '../setup-runtime.js';

const VALUES: readonly number[] = PARALLEL_VALUES;

const limitCase = async function limitCase(): Promise<void> {
  const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(mv('magic2'));
  const probe: Tracker = tracker();
  await Promise.all(VALUES.map(async (value: number): Promise<number> => await gate(
    async (): Promise<number> => await probe.run(async (): Promise<number> => {
      await settle();
      return value;
    }),
  )));
  expect(probe.peak()).toBeLessThanOrEqual(mv('magic2'));
};

const gateErrorsCase = async (): Promise<void> => {
  expect((): <T>(fn: () => Promise<T>) => Promise<T> => createLimiter(mv('magic0'))).toThrow(FsError);
  const gate = createLimiter(mv('magic1'));
  await expect(gate(async (): Promise<number> => {
    await Promise.resolve();
    throw new Error('boom');
  })).rejects.toThrow('boom');
  expect(await gate(async (): Promise<number> => await Promise.resolve(mv('magic1')))).toBe(mv('magic1'));
};

const clampCase = (): void => {
  expect([clampConcurrency(NO_VALUE), clampConcurrency(mv('magic2'))]).toEqual([autoConcurrency(), mv('magic2')]);
  [mv('magic0'), mv('magic1p5')].forEach((value: number): void => {
    expect((): number => clampConcurrency(value)).toThrow(FsError);
  });
};

const ROWS: readonly Row[] = [
  row('defaults to the available core count', (): void => {
    const env: NodeJS.ProcessEnv = runtimeEnv();
    delete env.OPENCODE_FS_CONCURRENCY;
    expect(autoConcurrency()).toBe(Math.max(mv('magic1'), os.availableParallelism()));
  }),
  row('reads a valid environment override', (): void => {
    runtimeEnv().OPENCODE_FS_CONCURRENCY = '3';
    expect(autoConcurrency()).toBe(mv('magic3'));
  }),
  row('ignores invalid environment overrides', (): void => {
    const env: NodeJS.ProcessEnv = runtimeEnv();
    for (const value of ['0', 'nope']) {
      env.OPENCODE_FS_CONCURRENCY = value;
      expect(autoConcurrency()).toBeGreaterThanOrEqual(mv('magic1'));
    }
  }),
  row('clamps explicit concurrency', clampCase),
  row('limits work through a shared gate', limitCase),
  row('validates the gate limit and releases after failures', gateErrorsCase),
];

export const ENV_GATE_CASES = ROWS;
