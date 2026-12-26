import { ONE } from '../numbers/one.js';
import { TWO } from '../numbers/two.js';
import { ZERO } from '../numbers/zero.js';

/** Folds two non-negative integers bit by bit with supplied predicates. */
export const foldBits = function foldBits(
  left: number,
  right: number,
  more: (leftBit: number, rightBit: number) => boolean,
  keep: (leftBit: number, rightBit: number) => boolean,
): number {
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
