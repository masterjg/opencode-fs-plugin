import * as fc from 'fast-check';
import {
  describe,
  expect,
  test,
} from 'vitest';
import { mv } from '../magic-numbers.js';
import { parseMode } from '../../src/core/mode.js';
import { parseSize } from '../../src/core/format.js';

describe('parser properties', (): void => {
  test(
    'accepts every literal integer size and octal mode',
    (): void => {
      const options: { numRuns: number } = { numRuns: mv('magic250') };
      fc.assert(
        fc.property(
          fc.integer({ max: mv('magic1000000000000'), min: mv('magic0') }),
          fc.integer({ max: mv('magic0o7777'), min: mv('magic0o100') }),
          (size: number, mode: number): void => {
            expect(parseSize(String(size))).toBe(size);
            expect(parseMode(
              mode.toString(mv('magic8')),
              mv('magic0'),
              false,
            )).toBe(mode);
          },
        ),
        options,
      );
      expect(options.numRuns).toBeGreaterThan(mv('magic0'));
    },
    mv('magic60000'),
  );
});
