import type * as fs from 'node:fs/promises';
import {
  aroundEach,
  describe,
  it,
  vi,
} from 'vitest';
import { aroundFaults, type Case } from './core-error-mapping-support.js';
import { INJECTED_CASES_B, realErrnoCase } from './core-error-mapping-job-cases.js';
import { INJECTED_CASES_A } from './core-error-mapping-cases.js';

type FsModule = typeof fs;

vi.mock('node:fs/promises', async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const { wrapFs } = await import('./fault-proxy.js');
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
});

aroundEach(aroundFaults);

const injectedCases: readonly Case[] = [
  ...INJECTED_CASES_A,
  ...INJECTED_CASES_B,
];

describe('injected filesystem faults', (): void => {
  for (const { name, check } of injectedCases) {
    it(name, check);
  }
});
describe('real errno mapping', (): void => {
  it('maps an unreadable archive target to an access error', async (): Promise<void> => await realErrnoCase());
});
