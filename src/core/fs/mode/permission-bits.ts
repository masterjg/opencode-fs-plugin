import { bitwiseAnd } from '../../support/bitwise/bitwise-and.js';
import { bitwiseOr } from '../../support/bitwise/bitwise-or.js';
import type { ClauseBits } from './clause-bits.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { Ro } from '../../support/readonly/ro.js';
import { ZERO } from '../../support/numbers/zero.js';

const OCTAL_111 = 0o111;
const OCTAL_222 = 0o222;
const OCTAL_444 = 0o444;
const OCTAL_1000 = 0o1000;
const OCTAL_2000 = 0o2000;
const OCTAL_4000 = 0o4000;

const PERMISSION_BITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['r', OCTAL_444],
  ['w', OCTAL_222],
  ['x', OCTAL_111],
]);

const executeBit = function executeBit(
  whoMask: number,
  current: number,
  isDirectory: boolean,
): number {
  if (isDirectory || bitwiseAnd(current, OCTAL_111) !== ZERO) {
    return bitwiseAnd(OCTAL_111, whoMask);
  }
  return ZERO;
};

const setidBits = function setidBits(who: string): number {
  const user: number = who === '' || who.includes('u') ? OCTAL_4000 : ZERO;
  const group: number = who === '' || who.includes('g') ? OCTAL_2000 : ZERO;
  return bitwiseOr(user, group);
};

const stickyBit = function stickyBit(who: string): number {
  if (who === '' || who.includes('o') || who.includes('a')) {
    return OCTAL_1000;
  }
  return ZERO;
};

const permissionCharBits = function permissionCharBits(
  character: string,
  clause: Ro<ClauseBits>,
): number {
  if (character === 'X') {
    return executeBit(
      clause.whoMask,
      clause.current,
      clause.isDirectory,
    );
  }
  if (character === 's') {
    return setidBits(clause.who);
  }
  if (character === 't') {
    return stickyBit(clause.who);
  }
  const permission: number | undefined = PERMISSION_BITS.get(character);
  if (typeof permission !== 'undefined') {
    return bitwiseAnd(permission, clause.whoMask);
  }
  throw new FsError(`Invalid mode: ${clause.mode}`, 'invalid');
};

/** Translates symbolic permission letters into masked permission bits. */
export const permissionBits = function permissionBits(clause: Ro<ClauseBits>): number {
  let result: number = ZERO;
  for (const character of clause.permissions) {
    result = bitwiseOr(result, permissionCharBits(character, clause));
  }
  return result;
};
