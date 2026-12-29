import { expect, it } from 'vitest';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';

const bitwise = new IntegerBitwiseOperations();

const ALTERNATING_BITS = 0b1010;

const FOURTH_BIT = 0b1000;

const HIGH_AND_MIDDLE_BITS = 0b110;

const HIGH_BIT = 0b100;

const LOWEST_BIT = 0b1;

const LOW_THREE_BITS = 0b111;

const LOW_TWO_BITS = 0b11;

const MIDDLE_BIT = 0b10;

const NO_BITS = 0;

const ONE_BIT_SHIFT = 1;

const TWO_BIT_SHIFT = 2;

it('computes bitwise AND and OR for non-negative integers', (): void => {
  expect(bitwise.and(HIGH_AND_MIDDLE_BITS, LOW_TWO_BITS)).toBe(MIDDLE_BIT);
  expect(bitwise.and(LOWEST_BIT, NO_BITS)).toBe(NO_BITS);
  expect(bitwise.or(HIGH_BIT, LOW_TWO_BITS)).toBe(LOW_THREE_BITS);
  expect(bitwise.or(MIDDLE_BIT, MIDDLE_BIT)).toBe(MIDDLE_BIT);
});

it('computes masked complements and right shifts', (): void => {
  expect(bitwise.complement(LOW_THREE_BITS, LOW_THREE_BITS)).toBe(NO_BITS);
  expect(bitwise.complement(MIDDLE_BIT, LOW_TWO_BITS)).toBe(LOWEST_BIT);
  expect(bitwise.shiftRight(FOURTH_BIT, ONE_BIT_SHIFT)).toBe(HIGH_BIT);
  expect(bitwise.shiftRight(ALTERNATING_BITS, TWO_BIT_SHIFT)).toBe(MIDDLE_BIT);
});
