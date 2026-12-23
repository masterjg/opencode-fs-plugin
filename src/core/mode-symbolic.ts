import {
  bitwiseAnd,
  bitwiseComplement,
  bitwiseOr,
} from './bitwise.js';
import { EIGHT, ZERO } from './numbers.js';
import { groupText, matchGroups } from './regex-groups.js';
import {
  OCTAL_007,
  OCTAL_022,
  OCTAL_070,
  OCTAL_1000,
  OCTAL_111,
  OCTAL_2000,
  OCTAL_222,
  OCTAL_4000,
  OCTAL_444,
  OCTAL_700,
  OCTAL_777,
  OCTAL_7777,
} from './numbers-base.js';
import type { DeepReadonly } from './readonly.js';
import { FsError } from './errors.js';
import { mapValue } from './collection.js';

/** Default umask for symbolic mode evaluation. */
const DEFAULT_UMASK: number = OCTAL_022;
const WHO_BITS: ReadonlyMap<string, number> = new Map([
  ['a', OCTAL_777],
  ['g', OCTAL_070],
  ['o', OCTAL_007],
  ['u', OCTAL_700],
]);
const PERMISSION_BITS: ReadonlyMap<string, number> = new Map([
  ['r', OCTAL_444],
  ['w', OCTAL_222],
  ['x', OCTAL_111],
]);

/** Combines mapped bits across an iterable. @param items - Items to map. @param bitsFor - Bit mapper per item. @returns Combined bits. */
const orBits = (items: string, bitsFor: (item: string) => number): number => {
  let result: number = ZERO;
  for (const item of items) {
    result = bitwiseOr(result, bitsFor(item));
  }
  return result;
};

/** Builds the permission mask for the `who` part of a symbolic clause. @param who - Clause `who` letters. @param umask - Process umask. @returns Permission mask. */
const whoMaskFor = (who: string, umask: number): number => {
  if (who.length === ZERO) {
    return bitwiseComplement(umask, OCTAL_777);
  }
  return orBits(who, (character: string): number => mapValue(
    WHO_BITS,
    character,
    ZERO,
  ));
};

/** Applies the conditional execute bit of `X`. @param whoMask - Permission mask for the clause. @param current - Mode accumulated so far. @param isDirectory - Whether `X` applies unconditionally. @returns Execute bits. */
const executeBit = (whoMask: number, current: number, isDirectory: boolean): number => {
  if (isDirectory || bitwiseAnd(current, OCTAL_111) !== ZERO) {
    return bitwiseAnd(OCTAL_111, whoMask);
  }
  return ZERO;
};

/** Applies the setuid/setgid bits of `s`. @param who - Clause `who` letters. @returns Special bits. */
const setidBits = (who: string): number => {
  const user: number = who === '' || who.includes('u') ? OCTAL_4000 : ZERO;
  const group: number = who === '' || who.includes('g') ? OCTAL_2000 : ZERO;
  return bitwiseOr(user, group);
};

/** Applies the sticky bit of `t`. @param who - Clause `who` letters. @returns Sticky bit. */
const stickyBit = (who: string): number => {
  if (who === '' || who.includes('o') || who.includes('a')) {
    return OCTAL_1000;
  }
  return ZERO;
};

/** Inputs for one symbolic permission clause. */
interface ClauseBits {
  current: number;
  isDirectory: boolean;
  mode: string;
  permissions: string;
  who: string;
  whoMask: number;
}

/** Maps one permission character to its bits. @param character - One permission character from the clause. @param clause - Clause letters, masks, and current mode. @returns The bits contributed by this character. */
const permissionCharBits = (character: string, clause: DeepReadonly<ClauseBits>): number => {
  const {
    current,
    isDirectory,
    mode,
    who,
    whoMask,
  } = clause;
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

/** Maps a permission string to its bits. @param clause - Clause letters, masks, and current mode. @returns The combined permission bits. */
const permissionBits = (clause: DeepReadonly<ClauseBits>): number =>
  orBits(clause.permissions, (character: string): number => permissionCharBits(character, clause));

/** Applies one clause operator to the accumulated mode. @param result - Accumulated mode. @param operator - Clause operator. @param whoMask - Mask for the clause `who` letters. @param bits - Permission bits contributed by the clause. @returns Updated mode. */
const applyOperator = (result: number, operator: string, whoMask: number, bits: number): number => {
  if (operator === '+') {
    return bitwiseOr(result, bits);
  }
  if (operator === '-') {
    return bitwiseAnd(result, bitwiseComplement(bits, OCTAL_7777));
  }
  return bitwiseOr(bitwiseAnd(result, bitwiseComplement(whoMask, OCTAL_7777)), bits);
};

/** Applies one comma-separated symbolic clause. @param clause - Symbolic clause. @param result - Accumulated mode. @param isDirectory - Whether the target is a directory. @param umask - Process umask. @param mode - Original mode text for errors. @returns Updated mode. */
interface ClauseParts {
  readonly operator: string;
  readonly permissions: string;
  readonly who: string;
}

/** Parses the components of one symbolic mode clause. @param clause - Symbolic clause. @param mode - Whole mode text for errors. @returns The clause components. */
const parseClause = (clause: string, mode: string): ClauseParts => {
  const match: RegExpExecArray | null = (/^(?<who>[ugoa]*)(?<op>[+\-=])(?<permissions>.*)$/u).exec(clause);
  if (match === null) {
    throw new FsError(`Invalid mode: ${mode}`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  return {
    operator: groupText(
      groups,
      'op',
      '',
    ),
    permissions: groupText(
      groups,
      'permissions',
      '',
    ),
    who: groupText(
      groups,
      'who',
      '',
    ),
  };
};

const applyClause = (clause: string, result: number, isDirectory: boolean, umask: number, mode: string): number => {
  const {
    who,
    operator,
    permissions,
  }: ClauseParts = parseClause(clause, mode);
  if (permissions.length === ZERO && operator !== '=') {
    return result;
  }
  const whoMask: number = whoMaskFor(who, umask);
  const bits: number = permissionBits({
    current: result,
    isDirectory,
    mode,
    permissions,
    who,
    whoMask,
  });
  return applyOperator(
    result,
    operator,
    whoMask,
    bits,
  );
};

/** Parses an octal or symbolic chmod mode. @param mode - Mode text. @param base - Starting mode for symbolic expressions. @param isDirectory - Whether the target is a directory. @param umask - Process umask. @returns Numeric mode. */
export const parseMode = (mode: string, base: number, isDirectory: boolean, umask: number = DEFAULT_UMASK): number => {
  if (mode.length === ZERO) {
    throw new FsError('mode is empty.', 'invalid');
  }
  if ((/^[0-7]{3,4}$/u).test(mode)) {
    return Number.parseInt(mode, EIGHT);
  }
  let result: number = bitwiseAnd(base, OCTAL_7777);
  for (const clause of mode.split(',')) {
    result = applyClause(
      clause,
      result,
      isDirectory,
      umask,
      mode,
    );
  }
  return bitwiseAnd(result, OCTAL_7777);
};
