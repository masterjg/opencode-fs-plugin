import {
  ONE,
  TWO,
  ZERO,
} from './numbers.js';

/**
 * Checks whether both operands are non-zero.
 * @param first - First value.
 * @param second - Second value.
 * @returns Whether both are set.
 */
const bothSet = (first: number, second: number): boolean => first === ONE && second === ONE;

/**
 * Checks whether either operand is non-zero.
 * @param first - First value.
 * @param second - Second value.
 * @returns Whether either is set.
 */
const eitherSet = (first: number, second: number): boolean => first === ONE || second === ONE;

/**
 * Computes bitwise operations for non-negative integers.
 * @param left - First operand.
 * @param right - Second operand.
 * @param more - Loop predicate.
 * @param keep - Bit predicate.
 * @returns The folded value.
 */
const foldBits = (
  left: number,
  right: number,
  more: (leftBit: number, rightBit: number) => boolean,
  keep: (leftBit: number, rightBit: number) => boolean,
): number => {
  let firstValue: number = left;
  let secondValue: number = right;
  let result: number = ZERO;
  let place: number = ONE;
  while (more(firstValue, secondValue)) {
    if (keep(firstValue % TWO, secondValue % TWO)) {
      result += place;
    }
    firstValue = Math.floor(firstValue / TWO);
    secondValue = Math.floor(secondValue / TWO);
    place *= TWO;
  }
  return result;
};

/**
 * Computes bitwise AND for non-negative integers.
 * @param left - First operand.
 * @param right - Second operand.
 * @returns Bitwise AND.
 */
export const bitwiseAnd = (left: number, right: number): number => foldBits(
  left,
  right,
  (firstValue: number, secondValue: number): boolean => firstValue > ZERO && secondValue > ZERO,
  bothSet,
);

/**
 * Computes bitwise OR for non-negative integers.
 * @param left - First operand.
 * @param right - Second operand.
 * @returns Bitwise OR.
 */
export const bitwiseOr = (left: number, right: number): number => foldBits(
  left,
  right,
  (firstValue: number, secondValue: number): boolean => firstValue > ZERO || secondValue > ZERO,
  eitherSet,
);

/**
 * Clears the bits selected by a mask from a value.
 * @param value - Value to clear bits from.
 * @param mask - Bits to invert within.
 * @returns Value with masked bits inverted.
 */
export const bitwiseComplement = (value: number, mask: number): number => mask - bitwiseAnd(value, mask);

/**
 * Shifts a non-negative integer right.
 * @param value - Value to shift.
 * @param bits - Number of bit positions.
 * @returns Shifted value.
 */
export const shiftRight = (value: number, bits: number): number => {
  const scale: number = TWO ** bits;
  return Math.floor(value / scale);
};
