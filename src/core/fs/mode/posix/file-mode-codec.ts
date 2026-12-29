import type { FileModeCodec as BaseFileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NumberRadices } from '@/core/number-radices.js';
import { PermissionBits } from '@/core/fs/mode/posix/permission-bits.js';
import { ModeClauseApplier as PosixModeClauseApplier } from '@/core/fs/mode/posix/mode-clause-applier.js';
import { ModeParser as PosixModeParser } from '@/core/fs/mode/posix/mode-parser.js';
import {
  PermissionBitsResolver as PosixPermissionBitsResolver,
} from '@/core/fs/mode/posix/permission-bits-resolver.js';
import { WhoMaskResolver as PosixWhoMaskResolver } from '@/core/fs/mode/posix/who-mask-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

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

/** POSIX mode formatter, parser, and umask-safe mode transformer. */
export class FileModeCodec extends RuntimeService implements BaseFileModeCodec {
  private readonly bitwise: IntegerBitwiseOperations;

  private readonly defaultUmask: number = FileModeMasks.defaultUmask;

  private readonly fullModeMask: number = FileModeMasks.fullPermissions;

  private readonly octalRadix: number = NumberRadices.octal;

  private readonly parser: PosixModeParser;

  private readonly typeChars: ReadonlyMap<number, string> = TYPE_CHARS;

  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    const bitwise = new IntegerBitwiseOperations();
    this.bitwise = bitwise;
    const regexGroups = new NamedRegexGroups();

    const whoMasks = new PosixWhoMaskResolver(bitwise);

    const permissionBits = new PosixPermissionBitsResolver(bitwise);

    const clauses = new PosixModeClauseApplier({
      bitwise,
      permissionBits,
      regexGroups,
      whoMasks,
    });
    this.parser = new PosixModeParser(bitwise, clauses);
  }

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

  public formatOctal(mode: number): string {
    const digits: string = this.bitwise.and(mode, this.fullModeMask).toString(this.octalRadix);
    return digits.padStart(MODE_OCTAL_WIDTH, '0');
  }

  public parse(mode: string, base: number, isDirectory: boolean, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.defaultUmask : umask;
    return this.parser.parse(
      mode,
      base,
      isDirectory,
      effectiveUmask,
    );
  }

  public safeDirectoryMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;

    const sticky: number = this.bitwise.and(mode, PermissionBits.sticky);
    return this.bitwise.or(sticky, this.maskPermissions(mode, effectiveUmask));
  }

  public safeMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;
    return this.maskPermissions(mode, effectiveUmask);
  }

  private maskPermissions(mode: number, umask: number): number {
    const filtered: number = this.bitwise.and(mode, PermissionBits.all);
    return this.bitwise.and(filtered, this.bitwise.complement(umask, PermissionBits.all));
  }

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
