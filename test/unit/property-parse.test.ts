import * as fc from 'fast-check';
import {
  describe,
  expect,
  test,
} from 'vitest';
import {
  magic0,
  magic0o100,
  magic0o7777,
  magic1000000000000,
  magic250,
  magic60000,
  magic8,
} from '../magic-numbers.js';
import { parseMode } from '../../src/core/mode.js';
import { parseSize } from '../../src/core/format.js';

describe('parser properties', (): void => {
  test(
    'accepts every literal integer size and octal mode',
    (): void => {
      fc.assert(
        fc.property(
          fc.integer({ max: magic1000000000000, min: magic0 }),
          fc.integer({ max: magic0o7777, min: magic0o100 }),
          (size: number, mode: number): void => {
            expect(parseSize(String(size))).toBe(size);
            expect(parseMode(
              mode.toString(magic8),
              magic0,
              false,
            )).toBe(mode);
          },
        ),
        { numRuns: magic250 },
      );
    },
    magic60000,
  );
});
