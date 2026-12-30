import { CollectionSizes } from '@/core/collection-sizes.js';
import type { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { PermissionBits } from '@/core/fs/mode/posix/permission-bits.js';

const WHO_BITS: ReadonlyMap<string, number> = new Map<string, number>([
  ['a', PermissionBits.all],
  ['g', PermissionBits.group],
  ['o', PermissionBits.other],
  ['u', PermissionBits.user],
]);

/**
 * POSIX who-selector resolver backed by injected bitwise operations.
 */
export class WhoMaskResolver {
  private readonly bitwise: IntegerBitwiseOperations;

  private readonly fullMask: number = PermissionBits.all;

  private readonly whoBits: ReadonlyMap<string, number> = WHO_BITS;

  /**
   * Creates the who mask resolver instance.
   *
   * @param bitwise The bitwise input.
   */
  public constructor(bitwise: IntegerBitwiseOperations) {
    this.bitwise = bitwise;
  }

  /**
   * Handles the mask operation.
   *
   * @param who The who input.
   * @param umask The umask input.
   * @returns The resulting value.
   */
  public mask(who: string, umask: number): number {
    if (who.length === CollectionSizes.empty) {
      return this.bitwise.complement(umask, this.fullMask);
    }
    let result: number = PermissionBits.none;
    for (const character of who) {
      result = this.bitwise.or(result, this.whoBits.get(character) ?? PermissionBits.none);
    }
    return result;
  }
}
