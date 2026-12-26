import {
  describe,
  expect,
  it,
} from 'vitest';
import { JOB_CASES_A } from './jobs-cases-a.js';
import { JOB_CASES_B } from './jobs-cases-b.js';
import { JOB_CASES_C } from './jobs-cases-c.js';

const CASES: Map<string, () => Promise<void>> = new Map([
  ...JOB_CASES_A,
  ...JOB_CASES_B,
  ...JOB_CASES_C,
]);

describe('JobManager', (): void => {
  it.each([...CASES])('%s', async (name: string, run: () => Promise<void>): Promise<void> => {
    expect(name).toBeTruthy();
    await run();
  });
});
