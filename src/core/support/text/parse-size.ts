import { FsError } from '../errors/fs-error.js';
import { groupText } from '../regex/group-text.js';
import { KIBIBYTE } from '../numbers/kibibyte.js';
import { ONE } from '../numbers/one.js';
import { parseSizeMatch } from './parse-size-match.js';
import { ZERO } from '../numbers/zero.js';

const SIZE_PATTERN: RegExp = /^(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?)(?<suffix>[KMGTPE]?)(?:i?B)?$/iu;
const SUFFIXES = 'KMGTPE';

const sizeMultiplier = function sizeMultiplier(suffix: string): number {
  const exponent: number = suffix === '' ? ZERO : SUFFIXES.indexOf(suffix) + ONE;
  return exponent === ZERO ? ONE : KIBIBYTE ** exponent;
};

/** Parses a human-readable byte size into a rounded byte count. */
export const parseSize = function parseSize(value: string): number {
  if (value.length === ZERO) {
    throw new FsError('size is empty.', 'invalid');
  }
  const groups: Record<string, string> = parseSizeMatch(value.trim(), SIZE_PATTERN);
  const sign: number = groups.sign === '-' ? -ONE : ONE;
  const amount: number = Number(groups.number);
  const suffix: string = groupText(
    groups,
    'suffix',
    '',
  ).toUpperCase();
  return sign * Math.round(amount * sizeMultiplier(suffix));
};
