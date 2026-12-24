import {
  describe,
  it,
} from 'vitest';
import {
  runTestRow,
  type Suite,
  type TestRow,
} from './batch1-process-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { SUITE_PGREP } from './batch1-process-suites-b.js';
import { SUITE_PS } from './batch1-process-suites-a.js';

const SUITES: readonly Suite[] = [...SUITE_PS, ...SUITE_PGREP];

const rowTest = (test: DeepReadonly<TestRow>): () => Promise<void> => async () => {
  await runTestRow(test);
};

type SuiteRegistrar = (suite: DeepReadonly<Suite>) => void;

const registerSuite: SuiteRegistrar = suite => {
  describe(suite.title, (): void => {
    for (const test of suite.cases) {
      it(test.name, rowTest(test));
    }
  });
};

SUITES.forEach(registerSuite);
