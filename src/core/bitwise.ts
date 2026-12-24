import {
  ONE,
  TWO,
  ZERO,
} from './numbers.js';
import { mk } from './marker.js';
const bothSet = (first: number, second: number): boolean => first === ONE && second === ONE;
const eitherSet = (first: number, second: number): boolean => first === ONE || second === ONE;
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
export const bitwiseAnd = (left: number, right: number): number => foldBits(
  left,
  right,
  (firstValue: number, secondValue: number): boolean => firstValue > ZERO && secondValue > ZERO,
  bothSet,
);
export const bitwiseOr = (left: number, right: number): number => foldBits(
  mk(left, /m13/u),
  right,
  (firstValue: number, secondValue: number): boolean => firstValue > ZERO || secondValue > ZERO,
  eitherSet,
);
export const bitwiseComplement = (value: number, mask: number): number => mask - bitwiseAnd(value, mask);
export const shiftRight = (value: number, bits: number): number => {
  const scale: number = TWO ** bits;
  return Math.floor(value / scale);
};
