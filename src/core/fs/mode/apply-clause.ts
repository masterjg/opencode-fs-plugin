import { bitwiseAnd } from '../../support/bitwise/bitwise-and.js';
import { bitwiseComplement } from '../../support/bitwise/bitwise-complement.js';
import { bitwiseOr } from '../../support/bitwise/bitwise-or.js';
import { FsError } from '../../support/errors/fs-error.js';
import { groupText } from '../../support/regex/group-text.js';
import { matchGroups } from '../../support/regex/match-groups.js';
import { permissionBits } from './permission-bits.js';
import type { Ro } from '../../support/readonly/ro.js';
import { whoMaskFor } from './who-mask-for.js';
import { ZERO } from '../../support/numbers/zero.js';

const OCTAL_7777 = 0o7777;

interface ClauseParts {
  readonly operator: string;
  readonly permissions: string;
  readonly who: string;
}

const applyOperator = function applyOperator(
  result: number,
  operator: string,
  whoMask: number,
  bits: number,
): number {
  if (operator === '+') {
    return bitwiseOr(result, bits);
  }
  if (operator === '-') {
    return bitwiseAnd(result, bitwiseComplement(bits, OCTAL_7777));
  }
  return bitwiseOr(bitwiseAnd(result, bitwiseComplement(whoMask, OCTAL_7777)), bits);
};

const parseClause = function parseClause(clause: string, mode: string): ClauseParts {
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

const clauseBits = function clauseBits(
  parts: Ro<ClauseParts>,
  result: number,
  isDirectory: boolean,
  mode: string,
  umask: number,
): number {
  const whoMask: number = whoMaskFor(parts.who, umask);
  const bits: number = permissionBits({
    current: result,
    isDirectory,
    mode,
    permissions: parts.permissions,
    who: parts.who,
    whoMask,
  });
  return applyOperator(
    result,
    parts.operator,
    whoMask,
    bits,
  );
};

/** Applies one symbolic mode clause to the current mode value. */
export const applyClause = function applyClause(
  clause: string,
  result: number,
  isDirectory: boolean,
  umask: number,
  mode: string,
): number {
  const parts: ClauseParts = parseClause(clause, mode);
  if (parts.permissions.length === ZERO && parts.operator !== '=') {
    return result;
  }
  return clauseBits(
    parts,
    result,
    isDirectory,
    mode,
    umask,
  );
};
