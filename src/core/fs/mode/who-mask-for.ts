import { bitwiseComplement } from '../../support/bitwise/bitwise-complement.js';
import { bitwiseOr } from '../../support/bitwise/bitwise-or.js';
import { ZERO } from '../../support/numbers/zero.js';

const OCTAL_007 = 0o007;
const OCTAL_070 = 0o070;
const OCTAL_700 = 0o700;
const OCTAL_777 = 0o777;

const WHO_BITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['a', OCTAL_777],
  ['g', OCTAL_070],
  ['o', OCTAL_007],
  ['u', OCTAL_700],
]);

/** Computes the permission mask for a symbolic who selector. */
export const whoMaskFor = function whoMaskFor(who: string, umask: number): number {
  if (who.length === ZERO) {
    return bitwiseComplement(umask, OCTAL_777);
  }
  let result: number = ZERO;
  for (const character of who) {
    result = bitwiseOr(result, WHO_BITS.get(character) ?? ZERO);
  }
  return result;
};
