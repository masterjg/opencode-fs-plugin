import {
  bitwiseAnd,
  bitwiseComplement,
  bitwiseOr,
} from './bitwise.js';
import {
  OCTAL_007,
  OCTAL_070,
  OCTAL_1000,
  OCTAL_111,
  OCTAL_2000,
  OCTAL_222,
  OCTAL_4000,
  OCTAL_444,
  OCTAL_700,
  OCTAL_777,
} from './numbers-base.js';
import { FsError } from './errors.js';
import { mapValue } from './collection.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

const whoBits: Map<string, number> = new Map();
whoBits.set('a', OCTAL_777);
whoBits.set('g', OCTAL_070);
whoBits.set('o', OCTAL_007);
whoBits.set('u', OCTAL_700);
const WHO_BITS: ReadonlyMap<string, number> = whoBits;
const PERMISSION_BITS: ReadonlyMap<string, number> = new Map([
  ['r', OCTAL_444],
  ['w', OCTAL_222],
  ['x', OCTAL_111],
]);
const orBits = (items: string, bitsFor: (item: string) => number): number => {
  let result: number = ZERO;
  for (const item of items) {
    result = bitwiseOr(result, bitsFor(item));
  }
  return result;
};
export const whoMaskFor = (who: string, umask: number): number => {
  if (who.length === ZERO) {
    return bitwiseComplement(umask, OCTAL_777);
  }
  return orBits(who, (character: string): number => mapValue(
    WHO_BITS,
    character,
    ZERO,
  ));
};
const executeBit = (whoMask: number, current: number, isDirectory: boolean): number => {
  if (isDirectory || bitwiseAnd(current, OCTAL_111) !== ZERO) {
    return bitwiseAnd(OCTAL_111, whoMask);
  }
  return ZERO;
};
const setidBits = (who: string): number => {
  const user: number = who === '' || who.includes('u') ? OCTAL_4000 : ZERO;
  const group: number = who === '' || who.includes('g') ? OCTAL_2000 : ZERO;
  return bitwiseOr(user, group);
};
const stickyBit = (who: string): number => {
  if (who === '' || who.includes('o') || who.includes('a')) {
    return OCTAL_1000;
  }
  return ZERO;
};
export type ClauseBits = { current: number; isDirectory: boolean }
  & { mode: string; permissions: string }
  & { who: string; whoMask: number };
const permissionCharBits = (character: string, clause: Ro<ClauseBits>): number => {
  const { current, ...remainder1 } = clause;
  const { isDirectory, ...remainder2 } = remainder1;
  const { mode, ...remainder3 } = remainder2;
  const { who, whoMask } = remainder3;
  if (character === 'X') {
    return executeBit(
      whoMask,
      current,
      isDirectory,
    );
  }
  if (character === 's') {
    return setidBits(who);
  }
  if (character === 't') {
    return stickyBit(who);
  }
  const permission: number | undefined = PERMISSION_BITS.get(character);
  if (typeof permission !== 'undefined') {
    return bitwiseAnd(permission, whoMask);
  }
  throw new FsError(`Invalid mode: ${mode}`, 'invalid');
};
export const permissionBits = (clause: Ro<ClauseBits>): number => orBits(
  clause.permissions,
  (character: string): number => permissionCharBits(character, clause),
);
