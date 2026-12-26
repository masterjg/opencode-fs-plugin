import type { BitwiseOperations } from '../../support/bitwise/bitwise-operations.js';
import type { ClauseBits } from './clause-bits.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { PermissionBitsResolver } from './permission-bits-resolver.js';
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

/** Default permission-letter resolver with special execute, setid, and sticky bits. */
export class DefaultPermissionBitsResolver implements PermissionBitsResolver {
  private readonly bitwise: Ro<BitwiseOperations>;

  private readonly permissionBits: ReadonlyMap<string, number> = PERMISSION_BITS;

  private readonly zero: number = ZERO;

  public constructor(bitwise: Ro<BitwiseOperations>) {
    this.bitwise = bitwise;
  }

  public resolve(clause: Ro<ClauseBits>): number {
    let result: number = this.zero;
    for (const character of clause.permissions) {
      result = this.bitwise.or(result, this.charBits(character, clause));
    }
    return result;
  }

  private charBits(character: string, clause: Ro<ClauseBits>): number {
    if (character === 'X') {
      return this.executeBit(
        clause.whoMask,
        clause.current,
        clause.isDirectory,
      );
    }
    if (character === 's') {
      return this.setidBits(clause.who);
    }
    if (character === 't') {
      return this.stickyBit(clause.who);
    }
    const permission: number | undefined = this.permissionBits.get(character);
    if (typeof permission !== 'undefined') {
      return this.bitwise.and(permission, clause.whoMask);
    }
    throw new FsError(`Invalid mode: ${clause.mode}`, 'invalid');
  }

  private executeBit(whoMask: number, current: number, isDirectory: boolean): number {
    if (isDirectory || this.bitwise.and(current, OCTAL_111) !== this.zero) {
      return this.bitwise.and(OCTAL_111, whoMask);
    }
    return this.zero;
  }

  private setidBits(who: string): number {
    const user: number = who === '' || who.includes('u') ? OCTAL_4000 : this.zero;
    const group: number = who === '' || who.includes('g') ? OCTAL_2000 : this.zero;
    return this.bitwise.or(user, group);
  }

  private stickyBit(who: string): number {
    if (who === '' || who.includes('o') || who.includes('a')) {
      return OCTAL_1000;
    }
    return this.zero;
  }
}
