import { ONE, TWO, ZERO } from "./numbers.js";

/**
 * Computes bitwise AND for non-negative integers.
 *
 * @param left - First operand.
 * @param right - Second operand.
 * @returns Bitwise AND of both operands.
 */
export const bitwiseAnd = function bitwiseAnd(left: number, right: number): number {
  let first: number = left;
  let second: number = right;
  let result: number = ZERO;
  let place: number = ONE;
  while (first > ZERO && second > ZERO) {
    const firstDigit: number = first % TWO;
    const secondDigit: number = second % TWO;
    if (firstDigit === ONE && secondDigit === ONE) {result += place;}
    first = Math.floor(first / TWO);
    second = Math.floor(second / TWO);
    place *= TWO;
  }
  return result;
};

/**
 * Computes bitwise OR for non-negative integers.
 *
 * @param left - First operand.
 * @param right - Second operand.
 * @returns Bitwise OR of both operands.
 */
export const bitwiseOr = function bitwiseOr(left: number, right: number): number {
  let first: number = left;
  let second: number = right;
  let result: number = ZERO;
  let place: number = ONE;
  while (first > ZERO || second > ZERO) {
    const firstDigit: number = first % TWO;
    const secondDigit: number = second % TWO;
    if (firstDigit === ONE || secondDigit === ONE) {result += place;}
    first = Math.floor(first / TWO);
    second = Math.floor(second / TWO);
    place *= TWO;
  }
  return result;
};

/**
 * Clears the bits selected by a mask from a value.
 *
 * @param value - Value to clear bits from.
 * @param mask - Bits to invert within.
 * @returns Value with masked bits inverted.
 */
export const bitwiseComplement = function bitwiseComplement(value: number, mask: number): number {
  return mask - bitwiseAnd(value, mask);
};

/**
 * Shifts a non-negative integer right.
 *
 * @param value - Value to shift.
 * @param bits - Number of bit positions.
 * @returns Shifted value.
 */
export const shiftRight = function shiftRight(value: number, bits: number): number {
  return Math.floor(value / TWO ** bits);
};
