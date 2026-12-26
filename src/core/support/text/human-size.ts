import { KIBIBYTE } from '../numbers/kibibyte.js';
import { ONE } from '../numbers/one.js';
import { TEN } from '../numbers/ten.js';
import { ZERO } from '../numbers/zero.js';

/** Formats a byte count using binary size units. */
export const humanSize = function humanSize(bytes: number): string {
  const units: readonly string[] = [
    'B',
    'K',
    'M',
    'G',
    'T',
    'P',
    'E',
  ];
  let value: number = Math.abs(bytes);
  let unit: number = ZERO;
  while (value >= KIBIBYTE && unit < units.length - ONE) {
    value /= KIBIBYTE;
    unit += ONE;
  }
  const sign: string = bytes < ZERO ? '-' : '';
  if (unit === ZERO) {
    return `${sign}${String(Math.trunc(value))}`;
  }
  const shown: string = value < TEN ? value.toFixed(ONE) : String(Math.trunc(value));
  return `${sign}${shown}${String(units[unit])}`;
};
