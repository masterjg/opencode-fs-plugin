import { expect, it } from 'vitest';
import { bitwiseAnd } from '@/core/support/bitwise/bitwise-and.js';
import { bitwiseComplement } from '@/core/support/bitwise/bitwise-complement.js';
import { bitwiseOr } from '@/core/support/bitwise/bitwise-or.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SEVEN } from '@/core/support/numbers/seven.js';
import { shiftRight } from '@/core/support/bitwise/shift-right.js';
import { SIX } from '@/core/support/numbers/six.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('computes bitwise AND and OR for non-negative integers', (): void => {
  expect(bitwiseAnd(SIX, THREE)).toBe(TWO);
  expect(bitwiseAnd(ONE, ZERO)).toBe(ZERO);
  expect(bitwiseOr(FOUR, THREE)).toBe(SEVEN);
  expect(bitwiseOr(TWO, TWO)).toBe(TWO);
});

it('computes masked complements and right shifts', (): void => {
  expect(bitwiseComplement(SEVEN, SEVEN)).toBe(ZERO);
  expect(bitwiseComplement(TWO, THREE)).toBe(ONE);
  expect(shiftRight(EIGHT, ONE)).toBe(FOUR);
  expect(shiftRight(TEN, TWO)).toBe(TWO);
});
