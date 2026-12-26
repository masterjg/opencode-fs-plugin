import * as fc from 'fast-check';
import {
  describe,
  expect,
  test,
} from 'vitest';
import {
  EIGHT,
  NUMBER_250,
  NUMBER_60000,
  NUMBER_64,
  ZERO,
} from '../../src/core/numbers.js';
import { NUMBER_1000000000000 } from '../numbers.js';
import { OCTAL_7777 } from '../../src/core/numbers-base.js';
import { parseMode } from '../../src/core/mode.js';
import { parseSize } from '../../src/core/format.js';

describe('parser properties', (): void => {
  test(
    'accepts every literal integer size and octal mode',
    (): void => {
      const options: { numRuns: number } = { numRuns: NUMBER_250 };
      fc.assert(
        fc.property(
          fc.integer({ max: NUMBER_1000000000000, min: ZERO }),
          fc.integer({ max: OCTAL_7777, min: NUMBER_64 }),
          (size: number, mode: number): void => {
            expect(parseSize(String(size))).toBe(size);
            expect(parseMode(
              mode.toString(EIGHT),
              ZERO,
              false,
            )).toBe(mode);
          },
        ),
        options,
      );
      expect(options.numRuns).toBeGreaterThan(ZERO);
    },
    NUMBER_60000,
  );
});
