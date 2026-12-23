import {
  bitwiseAnd,
  bitwiseComplement,
  bitwiseOr,
} from './bitwise.js';
import { groupText, matchGroups } from './regex-groups.js';
import { permissionBits, whoMaskFor } from './mode-symbolic-bits.js';
import type { DeepReadonly } from './readonly.js';
import { FsError } from './errors.js';
import { OCTAL_7777 } from './numbers-base.js';
import { ZERO } from './numbers.js';

/**
 * Applies one clause operator to the accumulated mode.
 * @param result - Accumulated mode.
 * @param operator - Clause operator.
 * @param whoMask - Mask for the clause `who` letters.
 * @param bits - Permission bits contributed by the clause.
 * @returns Updated mode.
 */
const applyOperator = (result: number, operator: string, whoMask: number, bits: number): number => {
  if (operator === '+') {
    return bitwiseOr(result, bits);
  }
  if (operator === '-') {
    return bitwiseAnd(result, bitwiseComplement(bits, OCTAL_7777));
  }
  return bitwiseOr(bitwiseAnd(result, bitwiseComplement(whoMask, OCTAL_7777)), bits);
};

/** The parsed components of one symbolic mode clause. */
interface ClauseParts {
  readonly operator: string;
  readonly permissions: string;
  readonly who: string;
}

/**
 * Parses the components of one symbolic mode clause.
 * @param clause - Symbolic clause.
 * @param mode - Whole mode text for errors.
 * @returns The clause components.
 */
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

/**
 * Computes the clause bits and applies one operator.
 * @param parts - Parsed clause components.
 * @param result - Accumulated mode.
 * @param isDirectory - Whether the target is a directory.
 * @param mode - Original mode text for errors.
 * @param umask - Process umask.
 * @returns Updated mode.
 */
const clauseBitCount = (
  parts: DeepReadonly<ClauseParts>,
  result: number,
  isDirectory: boolean,
  mode: string,
  umask: number,
): number => {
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

/**
 * Applies one comma-separated symbolic clause.
 * @param clause - Symbolic clause.
 * @param result - Accumulated mode.
 * @param isDirectory - Whether the target is a directory.
 * @param umask - Process umask.
 * @param mode - Original mode text for errors.
 * @returns Updated mode.
 */
export const applyClause = (
  clause: string,
  result: number,
  isDirectory: boolean,
  umask: number,
  mode: string,
): number => {
  const parts: ClauseParts = parseClause(clause, mode);
  if (parts.permissions.length === ZERO && parts.operator !== '=') {
    return result;
  }
  return clauseBitCount(
    parts,
    result,
    isDirectory,
    mode,
    umask,
  );
};
