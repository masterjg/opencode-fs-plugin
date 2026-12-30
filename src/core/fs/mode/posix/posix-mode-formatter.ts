import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import type { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NumberRadices } from '@/core/number-radices.js';
import { PermissionBits } from '@/core/fs/mode/posix/permission-bits.js';
import type { Ro } from '@/core/readonly/ro.js';

const BLOCK_DEVICE_FILE_TYPE = 0o060000;

const CHARACTER_DEVICE_FILE_TYPE = 0o020000;

const DIRECTORY_FILE_TYPE = 0o040000;

const FIFO_FILE_TYPE = 0o010000;

const FILE_TYPE_MASK = 0o170000;

const GROUP_PERMISSION_SHIFT = 3;

const MODE_OCTAL_WIDTH = 4;

const OTHER_PERMISSION_SHIFT = 0;

const SOCKET_FILE_TYPE = 0o140000;

const SYMLINK_FILE_TYPE = 0o120000;

const USER_PERMISSION_SHIFT = 6;

const TYPE_CHARS: ReadonlyMap<number, string> = new Map<number, string>([
  [FIFO_FILE_TYPE, 'p'],
  [CHARACTER_DEVICE_FILE_TYPE, 'c'],
  [DIRECTORY_FILE_TYPE, 'd'],
  [BLOCK_DEVICE_FILE_TYPE, 'b'],
  [SYMLINK_FILE_TYPE, 'l'],
  [SOCKET_FILE_TYPE, 's'],
]);

/**
 * Formats numeric POSIX modes as symbolic strings and octal digits.
 */
export class PosixModeFormatter {
  private readonly bitwise: Ro<IntegerBitwiseOperations>;

  private readonly fullModeMask: number = FileModeMasks.fullPermissions;

  private readonly octalRadix: number = NumberRadices.octal;

  private readonly typeChars: ReadonlyMap<number, string> = TYPE_CHARS;

  /**
   * Creates the posix mode formatter instance.
   *
   * @param bitwise The bitwise input.
   */
  public constructor(bitwise: Ro<IntegerBitwiseOperations>) {
    this.bitwise = bitwise;
  }

  /**
   * Formats the configured value.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public format(mode: number): string {
    const type: string = this.typeChars.get(this.bitwise.and(mode, FILE_TYPE_MASK)) ?? '-';
    const user: string = this.triplet(
      mode,
      USER_PERMISSION_SHIFT,
      PermissionBits.setUserId,
      's',
    );
    const group: string = this.triplet(
      mode,
      GROUP_PERMISSION_SHIFT,
      PermissionBits.setGroupId,
      's',
    );
    const other: string = this.triplet(
      mode,
      OTHER_PERMISSION_SHIFT,
      PermissionBits.sticky,
      't',
    );
    return `${type}${user}${group}${other}`;
  }

  /**
   * Formats the octal.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public formatOctal(mode: number): string {
    const digits: string = this.bitwise.and(mode, this.fullModeMask).toString(this.octalRadix);
    return digits.padStart(MODE_OCTAL_WIDTH, '0');
  }

  /**
   * Handles the triplet operation.
   *
   * @param mode The mode input.
   * @param shift The shift input.
   * @param special The special input.
   * @param specialChar The special char input.
   * @returns The resulting value.
   */
  private triplet(
    mode: number,
    shift: number,
    special: number,
    specialChar: string,
  ): string {
    const bits: number = this.bitwise.and(
      this.bitwise.shiftRight(mode, shift),
      PermissionBits.triplet,
    );
    const execute: boolean = this.bitwise.and(bits, PermissionBits.executeBit) !== PermissionBits.none;
    const specialSet: boolean = this.bitwise.and(mode, special) !== PermissionBits.none;
    let executeChar: string = '-';
    if (specialSet) {
      executeChar = execute ? specialChar : specialChar.toUpperCase();
    } else if (execute) {
      executeChar = 'x';
    }
    const readChar: string = this.bitwise.and(bits, PermissionBits.readBit) === PermissionBits.none ? '-' : 'r';
    const writeChar: string = this.bitwise.and(bits, PermissionBits.writeBit) === PermissionBits.none ? '-' : 'w';
    return `${readChar}${writeChar}${executeChar}`;
  }
}
