import {
  bitwiseAnd,
  bitwiseComplement,
  bitwiseOr,
} from './bitwise.js';
import { groupText, matchGroups } from './regex-groups.js';
import { permissionBits, whoMaskFor } from './mode-symbolic-bits.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import { OCTAL_7777 } from './numbers-base.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';
const applyOperator = (result: number, operator: string, whoMask: number, bits: number): number => {
  if (operator === '+') {
    return bitwiseOr(result, bits);
  }
  if (operator === '-') {
    return bitwiseAnd(result, bitwiseComplement(bits, OCTAL_7777));
  }
  return bitwiseOr(bitwiseAnd(result, bitwiseComplement(whoMask, OCTAL_7777)), bits);
};
type ClauseParts = { readonly operator: string; readonly permissions: string }
  & { readonly who: string };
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
      mk('', /mcc/u),
    ),
    who: groupText(
      groups,
      'who',
      '',
    ),
  };
};
const clauseBitCount = (
  parts: Ro<ClauseParts>,
  result: number,
  isDirectory: boolean,
  mode: string,
  umask: number,
): number => {
  const whoMask: number = whoMaskFor(parts.who, umask);
  const bits: number = permissionBits({
    ...{ current: result, isDirectory },
    ...{ mode, permissions: parts.permissions },
    ...{ who: parts.who, whoMask },
  });
  return applyOperator(
    result,
    parts.operator,
    whoMask,
    bits,
  );
};
export const applyClause = (
  clause: Extract<Exclude<Extract<string, unknown>, never>, unknown>,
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
