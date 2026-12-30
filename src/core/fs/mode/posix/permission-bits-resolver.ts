import type { ClauseBits } from '@/core/fs/mode/clause-bits.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { PermissionBits } from '@/core/fs/mode/posix/permission-bits.js';
import type { Ro } from '@/core/readonly/ro.js';

const PERMISSION_BITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['r', PermissionBits.read],
  ['w', PermissionBits.write],
  ['x', PermissionBits.execute],
]);

/**
 * POSIX permission-letter resolver with special execute, setid, and sticky bits.
 */
export class PermissionBitsResolver {
  private readonly bitwise: IntegerBitwiseOperations;

  private readonly permissionBits: ReadonlyMap<string, number> = PERMISSION_BITS;

  /**
   * Creates the permission bits resolver instance.
   *
   * @param bitwise The bitwise input.
   */
  public constructor(bitwise: IntegerBitwiseOperations) {
    this.bitwise = bitwise;
  }

  /**
   * Handles the sticky bit operation.
   *
   * @param who The who input.
   * @returns The resulting value.
   */
  private static stickyBit(who: string): number {
    if (who === '' || who.includes('o') || who.includes('a')) {
      return PermissionBits.sticky;
    }
    return PermissionBits.none;
  }

  /**
   * Resolves the configured value.
   *
   * @param clause The clause input.
   * @returns The resulting value.
   */
  public resolve(clause: Ro<ClauseBits>): number {
    let result: number = PermissionBits.none;
    for (const character of clause.permissions) {
      result = this.bitwise.or(result, this.charBits(character, clause));
    }
    return result;
  }

  /**
   * Handles the char bits operation.
   *
   * @param character The character input.
   * @param clause The clause input.
   * @returns The resulting value.
   */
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
      return PermissionBitsResolver.stickyBit(clause.who);
    }
    const permission: number | undefined = this.permissionBits.get(character);
    if (typeof permission !== 'undefined') {
      return this.bitwise.and(permission, clause.whoMask);
    }
    throw new FsError(`Invalid mode: ${clause.mode}`, 'invalid');
  }

  /**
   * Executes the bit.
   *
   * @param whoMask The who mask input.
   * @param current The current input.
   * @param isDirectory The is directory input.
   * @returns The resulting value.
   */
  private executeBit(whoMask: number, current: number, isDirectory: boolean): number {
    if (isDirectory || this.bitwise.and(current, PermissionBits.execute) !== PermissionBits.none) {
      return this.bitwise.and(PermissionBits.execute, whoMask);
    }
    return PermissionBits.none;
  }

  /**
   * Handles the setid bits operation.
   *
   * @param who The who input.
   * @returns The resulting value.
   */
  private setidBits(who: string): number {
    const user: number = who === '' || who.includes('u') ? PermissionBits.setUserId : PermissionBits.none;
    const group: number = who === '' || who.includes('g') ? PermissionBits.setGroupId : PermissionBits.none;
    return this.bitwise.or(user, group);
  }
}
