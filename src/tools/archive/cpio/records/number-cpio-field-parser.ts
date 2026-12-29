import type { Radix as CpioRadix } from './radix.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { Values } from '@/core/support/numbers/values.js';

const HEX_FIELD: RegExp = /^[0-9a-fA-F]{8}$/u;
const OCTAL_FIELD: RegExp = /^[0-7]{8}$/u;

/** Parses cpio numeric fields, rejecting malformed widths and digits. */
export class NumberCpioFieldParser {
  private readonly hexPattern: RegExp = HEX_FIELD;

  private readonly hexRadix: typeof Values.sixteen = Values.sixteen;

  private readonly octalPattern: RegExp = OCTAL_FIELD;

  public parse(text: string, radix: CpioRadix): number {
    const pattern: RegExp = radix === this.hexRadix
      ? this.hexPattern
      : this.octalPattern;
    if (!pattern.test(text)) {
      throw new FsError('Invalid cpio numeric field.', 'archive');
    }
    return Number.parseInt(text, radix);
  }
}
