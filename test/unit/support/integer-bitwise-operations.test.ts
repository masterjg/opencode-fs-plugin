import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import { Values } from '@/core/support/numbers/values.js';

const bitwise = new IntegerBitwiseOperations();

it('computes bitwise AND and OR for non-negative integers', (): void => {
  expect(bitwise.and(Digits.six, Digits.three)).toBe(Digits.two);
  expect(bitwise.and(Digits.one, Digits.zero)).toBe(Digits.zero);
  expect(bitwise.or(Digits.four, Digits.three)).toBe(Digits.seven);
  expect(bitwise.or(Digits.two, Digits.two)).toBe(Digits.two);
});

it('computes masked complements and right shifts', (): void => {
  expect(bitwise.complement(Digits.seven, Digits.seven)).toBe(Digits.zero);
  expect(bitwise.complement(Digits.two, Digits.three)).toBe(Digits.one);
  expect(bitwise.shiftRight(Digits.eight, Digits.one)).toBe(Digits.four);
  expect(bitwise.shiftRight(Values.ten, Digits.two)).toBe(Digits.two);
});
