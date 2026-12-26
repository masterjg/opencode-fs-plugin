import { bitwiseAnd } from '../../support/bitwise/bitwise-and.js';
import { bitwiseComplement } from '../../support/bitwise/bitwise-complement.js';
import { bitwiseOr } from '../../support/bitwise/bitwise-or.js';
import { EIGHT } from '../../support/numbers/eight.js';
import type { FileModeCodec } from './file-mode-codec.js';
import { FOUR } from '../../support/numbers/four.js';
import { OCTAL_022 } from '../../support/numbers/octal-022.js';
import { parseMode } from './parse-mode.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import { shiftRight } from '../../support/bitwise/shift-right.js';
import { SIX } from '../../support/numbers/six.js';
import { THREE } from '../../support/numbers/three.js';
import { ZERO } from '../../support/numbers/zero.js';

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

const triplet = function triplet(
  mode: number,
  shift: number,
  special: number,
  specialChar: string,
): string {
  const bits: number = bitwiseAnd(shiftRight(mode, shift), OCTAL_7);
  const execute: boolean = bitwiseAnd(bits, OCTAL_1) !== ZERO;
  const specialSet: boolean = bitwiseAnd(mode, special) !== ZERO;
  let executeChar: string = '-';
  if (specialSet) {
    executeChar = execute ? specialChar : specialChar.toUpperCase();
  } else if (execute) {
    executeChar = 'x';
  }
  const readChar: string = bitwiseAnd(bits, OCTAL_4) === ZERO ? '-' : 'r';
  const writeChar: string = bitwiseAnd(bits, OCTAL_2) === ZERO ? '-' : 'w';
  return `${readChar}${writeChar}${executeChar}`;
};

const maskPermissions = function maskPermissions(mode: number, umask: number): number {
  const filtered: number = bitwiseAnd(mode, OCTAL_777);
  return bitwiseAnd(filtered, bitwiseComplement(umask, OCTAL_777));
};

/** Default POSIX mode formatter, parser, and umask-safe mode transformer. */
export class DefaultFileModeCodec implements FileModeCodec {
  private readonly defaultUmask: number = OCTAL_022;

  private readonly modeMask: number = OCTAL_7777;

  private readonly radix: number = EIGHT;

  private readonly runtime: Ro<Runtime>;

  private readonly typeChars: ReadonlyMap<number, string> = TYPE_CHARS;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public format(mode: number): string {
    const type: string = this.typeChars.get(bitwiseAnd(mode, OCTAL_170000)) ?? '-';
    const user: string = triplet(
      mode,
      SIX,
      OCTAL_4000,
      's',
    );
    const group: string = triplet(
      mode,
      THREE,
      OCTAL_2000,
      's',
    );
    const other: string = triplet(
      mode,
      ZERO,
      OCTAL_1000,
      't',
    );
    return `${type}${user}${group}${other}`;
  }

  public formatOctal(mode: number): string {
    const digits: string = bitwiseAnd(mode, this.modeMask).toString(this.radix);
    return digits.padStart(FOUR, '0');
  }

  public parse(mode: string, base: number, isDirectory: boolean, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.defaultUmask : umask;
    return parseMode(
      mode,
      base,
      isDirectory,
      effectiveUmask,
    );
  }

  public safeDirectoryMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;
    const sticky: number = bitwiseAnd(mode, OCTAL_1000);
    return bitwiseOr(sticky, maskPermissions(mode, effectiveUmask));
  }

  public safeMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;
    return maskPermissions(mode, effectiveUmask);
  }
}
