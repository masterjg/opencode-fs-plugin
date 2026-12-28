import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioFieldParsing } from './cpio-field-parsing.js';
import type { CpioFieldRecord } from './cpio-field-record.js';
import type { CpioFieldRecordParsing } from './cpio-field-record-parsing.js';
import type { CpioHeaderFields } from './cpio-header-fields.js';
import type { CpioRadix } from './cpio-radix.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import { FIVE } from '@/core/support/numbers/five.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { NumberCpioFieldParser } from './number-cpio-field-parser.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SEVEN } from '@/core/support/numbers/seven.js';
import { SIX } from '@/core/support/numbers/six.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWELVE } from '@/core/support/numbers/twelve.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const FIELD_WIDTH = 8;
const NINE = 9;
const ELEVEN = 11;
const HEADER_LENGTH = 110;
const MAGIC_END = 6;
const NAME_INDEX = 11;
const MODE_INDEX = 1;
const HEX_F000 = 0xf000;
const OCTAL_170000 = 0o170000;
const OCTAL_FIELD: RegExp = /^[0-7]{8}$/u;

/** Parses cpio numeric field records and chooses hexadecimal or octal radix. */
export class CpioFieldRecordParser implements CpioFieldRecordParsing {
  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly eight: typeof EIGHT = EIGHT;

  private readonly eleven: number = ELEVEN;

  private readonly fields: Ro<CpioFieldParsing> = new NumberCpioFieldParser();

  private readonly fieldWidth: number = FIELD_WIDTH;

  private readonly headerLength: number = HEADER_LENGTH;

  private readonly hexMask: number = HEX_F000;

  private readonly magicEnd: number = MAGIC_END;

  private readonly modeIndex: number = MODE_INDEX;

  private readonly nameIndex: number = NAME_INDEX;

  private readonly nine: number = NINE;

  private readonly octalField: RegExp = OCTAL_FIELD;

  private readonly octalMask: number = OCTAL_170000;

  private readonly one: number = ONE;

  private readonly sixteen: typeof SIXTEEN = SIXTEEN;

  private readonly zero: number = ZERO;

  public nameFits(data: Buf, offset: number, size: number): boolean {
    const start: number = offset + this.headerLength;
    return size >= this.one
      && start + size <= data.length
      && data[start + size - this.one] === this.zero;
  }

  public parse(data: Buf, offset: number, preferred?: CpioRadix): CpioFieldRecord {
    const radix: CpioRadix = preferred ?? this.detectRadix(data, offset);
    const read = this.fieldReader(data, offset);
    const fields: CpioHeaderFields = [
      read(radix, ZERO),
      read(radix, ONE),
      read(radix, TWO),
      read(radix, THREE),
      read(radix, FOUR),
      read(radix, FIVE),
      read(radix, SIX),
      read(radix, SEVEN),
      read(radix, EIGHT),
      read(radix, this.nine),
      read(radix, TEN),
      read(radix, this.eleven),
      read(radix, TWELVE),
    ];
    return {
      fields,
      radix,
    };
  }

  private detectRadix(data: Buf, offset: number): CpioRadix {
    const modeText: string = this.rawField(
      data,
      offset,
      this.modeIndex,
    );
    const hexMode: number = this.fields.parse(modeText, this.sixteen);
    if (this.bitwise.and(hexMode, this.hexMask) !== this.zero) {
      return this.sixteen;
    }
    const octalMode: number = this.fields.parse(modeText, this.eight);
    if (hexMode !== this.zero || octalMode !== this.zero) {
      if (this.bitwise.and(octalMode, this.octalMask) !== this.zero) {
        return this.eight;
      }
      throw new FsError('Invalid cpio mode field.', 'archive');
    }
    return this.zeroModeRadix(data, offset);
  }

  private fieldReader(
    data: Buf,
    offset: number,
  ): (radix: CpioRadix, index: number) => number {
    return (radix: CpioRadix, index: number): number => this.fields.parse(
      this.rawField(
        data,
        offset,
        index,
      ),
      radix,
    );
  }

  private rawField(data: Buf, offset: number, index: number): string {
    const shift: number = index * this.fieldWidth;
    const start: number = offset + this.magicEnd + shift;
    const end: number = offset + this.magicEnd + this.fieldWidth + shift;
    return data.subarray(start, end).toString('ascii');
  }

  private zeroModeRadix(data: Buf, offset: number): CpioRadix {
    const nameText: string = this.rawField(
      data,
      offset,
      this.nameIndex,
    );
    const hexName: number = this.fields.parse(nameText, this.sixteen);
    if (this.nameFits(
      data,
      offset,
      hexName,
    )) {
      return this.sixteen;
    }
    const octalName: number | undefined = this.octalField.test(nameText)
      ? Number.parseInt(nameText, this.eight)
      : NO_VALUE;
    if (typeof octalName !== 'undefined' && this.nameFits(
      data,
      offset,
      octalName,
    )) {
      return this.eight;
    }
    throw new FsError('Truncated cpio name.', 'archive');
  }
}
