import {
  describe,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import { ENV_GATE_CASES } from './parallel-env-gate-cases.js';
import { MAP_CASES } from './parallel-map-cases.js';

const CASES: readonly (readonly [string, () => void | Promise<void>])[] = [
  ...ENV_GATE_CASES,
  ...MAP_CASES,
];

const SUITE: string = 'parallel helpers';

describe(SUITE, (): void => {
  for (const row of CASES) {
    it(row[magic0], row[magic1]);
  }
});
