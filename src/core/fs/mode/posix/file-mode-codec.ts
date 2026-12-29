
import type { FileModeCodec as BaseFileModeCodec } from '../file-mode-codec.js';
import { EIGHT } from '../../../support/numbers/digits/eight.js';
import { FOUR } from '../../../support/numbers/digits/four.js';
import { IntegerBitwiseOperations } from '../../../support/integer-bitwise-operations.js';

import { NamedRegexGroups } from '../../../support/regex/named-regex-groups.js';
import { OCTAL_022 } from '../../../support/numbers/values/octal-022.js';
import { ModeClauseApplier as PosixModeClauseApplier } from './mode-clause-applier.js';
import { ModeParser as PosixModeParser } from './mode-parser.js';
import { PermissionBitsResolver as PosixPermissionBitsResolver } from './permission-bits-resolver.js';
import { WhoMaskResolver as PosixWhoMaskResolver } from './who-mask-resolver.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Runtime } from '../../../runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SIX } from '../../../support/numbers/digits/six.js';
import { THREE } from '../../../support/numbers/digits/three.js';
import { ZERO } from '../../../support/numbers/digits/zero.js';

const OCTAL_1 = 0o1;
const OCTAL_2 = 0o2;
const OCTAL_4 = 0o4;
const OCTAL_7 = 0o7;
const OCTAL_1000 = 0o1000;
const OCTAL_2000 = 0o2000;
const OCTAL_4000 = 0o4000;
const OCTAL_777 = 0o777;
const OCTAL_7777 = 0o7777;
const OCTAL_010000 = 0o010000;
const OCTAL_020000 = 0o020000;
const OCTAL_040000 = 0o040000;
const OCTAL_060000 = 0o060000;
const OCTAL_120000 = 0o120000;
const OCTAL_140000 = 0o140000;
const OCTAL_170000 = 0o170000;

const TYPE_CHARS: ReadonlyMap<number, string> = new Map<number, string>([
  [OCTAL_010000, 'p'],
  [OCTAL_020000, 'c'],
  [OCTAL_040000, 'd'],
  [OCTAL_060000, 'b'],
  [OCTAL_120000, 'l'],
  [OCTAL_140000, 's'],
]);

/** POSIX mode formatter, parser, and umask-safe mode transformer. */
export class FileModeCodec extends RuntimeService implements BaseFileModeCodec {
  private readonly bitwise: IntegerBitwiseOperations;

  private readonly defaultUmask: number = OCTAL_022;

  private readonly modeMask: number = OCTAL_7777;

  private readonly parser: PosixModeParser;

  private readonly radix: number = EIGHT;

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
    const type: string = this.typeChars.get(this.bitwise.and(mode, OCTAL_170000)) ?? '-';
    const user: string = this.triplet(
      mode,
      SIX,
      OCTAL_4000,
      's',
    );
    const group: string = this.triplet(
      mode,
      THREE,
      OCTAL_2000,
      's',
    );
    const other: string = this.triplet(
      mode,
      ZERO,
      OCTAL_1000,
      't',
    );
    return `${type}${user}${group}${other}`;
  }

  public formatOctal(mode: number): string {
    const digits: string = this.bitwise.and(mode, this.modeMask).toString(this.radix);
    return digits.padStart(FOUR, '0');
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
    const sticky: number = this.bitwise.and(mode, OCTAL_1000);
    return this.bitwise.or(sticky, this.maskPermissions(mode, effectiveUmask));
  }

  public safeMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;
    return this.maskPermissions(mode, effectiveUmask);
  }

  private maskPermissions(mode: number, umask: number): number {
    const filtered: number = this.bitwise.and(mode, OCTAL_777);
    return this.bitwise.and(filtered, this.bitwise.complement(umask, OCTAL_777));
  }

  private triplet(
    mode: number,
    shift: number,
    special: number,
    specialChar: string,
  ): string {
    const bits: number = this.bitwise.and(this.bitwise.shiftRight(mode, shift), OCTAL_7);
    const execute: boolean = this.bitwise.and(bits, OCTAL_1) !== ZERO;
    const specialSet: boolean = this.bitwise.and(mode, special) !== ZERO;
    let executeChar: string = '-';
    if (specialSet) {
      executeChar = execute ? specialChar : specialChar.toUpperCase();
    } else if (execute) {
      executeChar = 'x';
    }
    const readChar: string = this.bitwise.and(bits, OCTAL_4) === ZERO ? '-' : 'r';
    const writeChar: string = this.bitwise.and(bits, OCTAL_2) === ZERO ? '-' : 'w';
    return `${readChar}${writeChar}${executeChar}`;
  }
}
