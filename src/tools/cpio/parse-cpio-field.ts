import type { CpioFieldParsing } from './cpio-field-parsing.js';
import type { CpioRadix } from './cpio-radix.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';

const HEX_FIELD: RegExp = /^[0-9a-fA-F]{8}$/u;
const OCTAL_FIELD: RegExp = /^[0-7]{8}$/u;

/** Parses cpio numeric fields, rejecting malformed widths and digits. */
export class NumberCpioFieldParser implements CpioFieldParsing {
  private readonly hexPattern: RegExp = HEX_FIELD;

  private readonly hexRadix: typeof SIXTEEN = SIXTEEN;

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
