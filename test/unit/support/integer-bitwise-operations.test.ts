import { expect, it } from 'vitest';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SEVEN } from '@/core/support/numbers/digits/seven.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const bitwise = new IntegerBitwiseOperations();

it('computes bitwise AND and OR for non-negative integers', (): void => {
  expect(bitwise.and(SIX, THREE)).toBe(TWO);
  expect(bitwise.and(ONE, ZERO)).toBe(ZERO);
  expect(bitwise.or(FOUR, THREE)).toBe(SEVEN);
  expect(bitwise.or(TWO, TWO)).toBe(TWO);
});

it('computes masked complements and right shifts', (): void => {
  expect(bitwise.complement(SEVEN, SEVEN)).toBe(ZERO);
  expect(bitwise.complement(TWO, THREE)).toBe(ONE);
  expect(bitwise.shiftRight(EIGHT, ONE)).toBe(FOUR);
  expect(bitwise.shiftRight(TEN, TWO)).toBe(TWO);
});
