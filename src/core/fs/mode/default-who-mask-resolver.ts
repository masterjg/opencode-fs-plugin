import type { BitwiseOperations } from '../../support/bitwise/bitwise-operations.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { WhoMaskResolver } from './who-mask-resolver.js';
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

/** Default who-selector resolver backed by injected bitwise operations. */
export class DefaultWhoMaskResolver implements WhoMaskResolver {
  private readonly bitwise: Ro<BitwiseOperations>;

  private readonly fullMask: number = OCTAL_777;

  private readonly whoBits: ReadonlyMap<string, number> = WHO_BITS;

  private readonly zero: number = ZERO;

  public constructor(bitwise: Ro<BitwiseOperations>) {
    this.bitwise = bitwise;
  }

  public mask(who: string, umask: number): number {
    if (who.length === this.zero) {
      return this.bitwise.complement(umask, this.fullMask);
    }
    let result: number = this.zero;
    for (const character of who) {
      result = this.bitwise.or(result, this.whoBits.get(character) ?? this.zero);
    }
    return result;
  }
}
