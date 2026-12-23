import { bitwiseAnd, shiftRight } from './bitwise.js';
import {
  EIGHT,
  FOUR,
  SIX,
  THREE,
  ZERO,
} from './numbers.js';
import {
  OCTAL_010000,
  OCTAL_020000,
  OCTAL_040000,
  OCTAL_060000,
  OCTAL_1,
  OCTAL_1000,
  OCTAL_120000,
  OCTAL_140000,
  OCTAL_170000,
  OCTAL_2,
  OCTAL_2000,
  OCTAL_4,
  OCTAL_4000,
  OCTAL_7,
  OCTAL_7777,
} from './numbers-base.js';

export { parseMode } from './mode-symbolic.js';

/**
 * Formats a mode as a four-digit octal string.
 *
 * @param mode - Numeric mode.
 * @returns Four-digit octal mode.
 */
export const formatOctalMode = (mode: number): string => {
  const digits: string = bitwiseAnd(mode, OCTAL_7777).toString(EIGHT);
  return digits.padStart(FOUR, '0');
};

/**
 * Formats one rwx triplet of a mode.
 *
 * @param mode - Numeric mode.
 * @param shift - Bit shift for this triplet.
 * @param special - Special bit for this triplet.
 * @param specialChar - Lowercase special character.
 * @returns Three-character permission string.
 */
const triplet = (mode: number, shift: number, special: number, specialChar: string): string => {
  const bits: number = bitwiseAnd(shiftRight(mode, shift), OCTAL_7);
  const execute: boolean = bitwiseAnd(bits, OCTAL_1) !== ZERO;
  const specialSet: boolean = bitwiseAnd(mode, special) !== ZERO;
  let executeChar: string = '-';
  if (specialSet) {
    executeChar = execute ? specialChar : specialChar.toUpperCase();
  } else if (execute) {
    executeChar = 'x';
  }
  const readChar: string = bitwiseAnd(bits, OCTAL_4) === ZERO ? '-' : 'r';
  const writeChar: string = bitwiseAnd(bits, OCTAL_2) === ZERO ? '-' : 'w';
  return `${readChar}${writeChar}${executeChar}`;
};

const TYPE_CHARS: Readonly<Record<number, string>> = {
  [OCTAL_010000]: 'p',
  [OCTAL_020000]: 'c',
  [OCTAL_040000]: 'd',
  [OCTAL_060000]: 'b',
  [OCTAL_120000]: 'l',
  [OCTAL_140000]: 's',
};

/**
 * Maps the file-type bits to the `ls -l` style character.
 *
 * @param mode - Mode bits.
 * @returns The type character, or `-` for a regular file.
 */
const fileType = (mode: number): string => TYPE_CHARS[bitwiseAnd(mode, OCTAL_170000)] ?? '-';

/**
 * Formats a mode as a symbolic rwx string.
 *
 * @param mode - Numeric mode.
 * @returns Symbolic mode string.
 */
export const formatMode = (mode: number): string => {
  const type: string = fileType(mode);
  const user: string = triplet(
    mode,
    SIX,
    OCTAL_4000,
    's',
  );
  const group: string = triplet(
    mode,
    THREE,
    OCTAL_2000,
    's',
  );
  const other: string = triplet(
    mode,
    ZERO,
    OCTAL_1000,
    't',
  );
  return `${type}${user}${group}${other}`;
};
