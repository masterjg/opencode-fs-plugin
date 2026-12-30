import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NumberRadices } from '@/core/number-radices.js';

const HEX_FIELD: RegExp = /^[0-9a-fA-F]{8}$/u;

const OCTAL_FIELD: RegExp = /^[0-7]{8}$/u;

/**
 * Parses cpio numeric fields, rejecting malformed widths and digits.
 */
export class NumberCpioFieldParser {
  private readonly hexPattern: RegExp = HEX_FIELD;

  private readonly octalPattern: RegExp = OCTAL_FIELD;

  /**
   * Parses the configured value.
   *
   * @param text The text input.
   * @param radix The radix input.
   * @returns The resulting value.
   */
  public parse(text: string, radix: CpioRadix): number {
    const pattern: RegExp = radix === NumberRadices.hexadecimal
      ? this.hexPattern
      : this.octalPattern;
    if (!pattern.test(text)) {
      throw new FsError('Invalid cpio numeric field.', 'archive');
    }
    return Number.parseInt(text, radix);
  }
}
