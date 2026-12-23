import {
  describe,
  it,
} from 'vitest';
import { CASES_A } from './sandbox-cases.js';
import { CASES_B } from './sandbox-cases-b.js';

const CASES = {
  ...CASES_A,
  ...CASES_B,
};

describe('Sandbox', (): void => {
  for (const name of Object.keys(CASES)) {
    it(name, CASES[name]);
  }
});
