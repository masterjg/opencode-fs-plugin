import { foldBits } from './fold-bits.js';
import { ONE } from '../numbers/one.js';
import { ZERO } from '../numbers/zero.js';

/** Computes bitwise OR for non-negative integers without bitwise syntax. */
export const bitwiseOr = (left: number, right: number): number => foldBits(
  left,
  right,
  (firstValue: number, secondValue: number): boolean => firstValue > ZERO || secondValue > ZERO,
  (leftBit: number, rightBit: number): boolean => leftBit === ONE || rightBit === ONE,
);
