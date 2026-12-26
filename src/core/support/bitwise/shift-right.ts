import { TWO } from '../numbers/two.js';

/** Shifts a non-negative integer right by the given bit count. */
export const shiftRight = (value: number, bits: number): number => {
  const scale: number = TWO ** bits;
  return Math.floor(value / scale);
};
