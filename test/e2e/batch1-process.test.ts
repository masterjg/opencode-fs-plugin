import {
  describe,
  it,
} from 'vitest';
import {
  runTestRow,
  type Suite,
} from './batch1-process-support.js';
import { SUITE_PGREP } from './batch1-process-suites-b.js';
import { SUITE_PS } from './batch1-process-suites-a.js';

const SUITES: readonly Suite[] = [...SUITE_PS, ...SUITE_PGREP];
for (const suite of SUITES) {
  describe(suite.title, (): void => {
    for (const test of suite.cases) {
      it(test.name, async (): Promise<void> => {
        await runTestRow(test);
      });
    }
  });
}
