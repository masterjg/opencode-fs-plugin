import type { Buf } from '@/core/readonly/buf.js';
import type { FieldRecord as CpioFieldRecord } from '@/tools/archive/cpio/records/field-record.js';
import { CpioHeaderDefaults } from '@/tools/archive/cpio/header/cpio-header-defaults.js';
import type { Fields as CpioHeaderFields } from '@/tools/archive/cpio/header/fields.js';
import { CpioHeaderLayout } from '@/tools/archive/cpio/header/cpio-header-layout.js';
import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';
import { FsError } from '@/core/errors/fs-error.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/no-value.js';
import { NumberCpioFieldParser } from '@/tools/archive/cpio/records/number-cpio-field-parser.js';
import { NumberRadices } from '@/core/number-radices.js';

const CHECK_FIELD_INDEX = 12;

const DEVICE_MAJOR_FIELD_INDEX = 7;

const DEVICE_MINOR_FIELD_INDEX = 8;

const HEX_FILE_TYPE_MASK = 0xf000;

const INODE_FIELD_INDEX = 0;

const LINK_COUNT_FIELD_INDEX = 4;

const NAME_TERMINATOR_BYTE = 0;

const OCTAL_FIELD: RegExp = /^[0-7]{8}$/u;

const SPECIAL_DEVICE_MAJOR_FIELD_INDEX = 9;

const SPECIAL_DEVICE_MINOR_FIELD_INDEX = 10;

/**
 * Parses cpio numeric field records and chooses hexadecimal or octal radix.
 */
export class FieldRecordParser {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly fields: NumberCpioFieldParser = new NumberCpioFieldParser();

  private readonly fieldWidth: number = CpioHeaderLayout.fieldWidth;

  private readonly headerLength: number = CpioHeaderLayout.headerLength;

  private readonly magicLength: number = CpioHeaderLayout.magicLength;

  private readonly nameTerminatorLength: number = CpioHeaderLayout.nameTerminatorLength;

  private readonly octalField: RegExp = OCTAL_FIELD;

  /**
   * Handles the name fits operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @param size The size input.
   * @returns The resulting value.
   */
  public nameFits(data: Buf, offset: number, size: number): boolean {
    const start: number = offset + this.headerLength;
    return size >= this.nameTerminatorLength
      && start + size <= data.length
      && data[start + size - this.nameTerminatorLength] === NAME_TERMINATOR_BYTE;
  }

  /**
   * Parses the configured value.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @param preferred The preferred input.
   * @returns The resulting value.
   */
  public parse(data: Buf, offset: number, preferred?: CpioRadix): CpioFieldRecord {
    const radix: CpioRadix = preferred ?? this.detectRadix(data, offset);
    const read = this.fieldReader(data, offset);
    const fields: CpioHeaderFields = [
      read(radix, INODE_FIELD_INDEX),
      read(radix, CpioHeaderLayout.modeFieldIndex),
      read(radix, CpioHeaderLayout.userIdFieldIndex),
      read(radix, CpioHeaderLayout.groupIdFieldIndex),
      read(radix, LINK_COUNT_FIELD_INDEX),
      read(radix, CpioHeaderLayout.mtimeFieldIndex),
      read(radix, CpioHeaderLayout.fileSizeFieldIndex),
      read(radix, DEVICE_MAJOR_FIELD_INDEX),
      read(radix, DEVICE_MINOR_FIELD_INDEX),
      read(radix, SPECIAL_DEVICE_MAJOR_FIELD_INDEX),
      read(radix, SPECIAL_DEVICE_MINOR_FIELD_INDEX),
      read(radix, CpioHeaderLayout.nameSizeFieldIndex),
      read(radix, CHECK_FIELD_INDEX),
    ];
    return {
      fields,
      radix,
    };
  }

  /**
   * Handles the detect radix operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @returns The resulting value.
   */
  private detectRadix(data: Buf, offset: number): CpioRadix {
    const modeText: string = this.rawField(
      data,
      offset,
      CpioHeaderLayout.modeFieldIndex,
    );
    const hexMode: number = this.fields.parse(modeText, NumberRadices.hexadecimal);
    if (this.bitwise.and(hexMode, HEX_FILE_TYPE_MASK) !== CpioHeaderDefaults.absentMode) {
      return NumberRadices.hexadecimal;
    }
    const octalMode: number = this.fields.parse(modeText, NumberRadices.octal);
    if (hexMode !== CpioHeaderDefaults.absentMode || octalMode !== CpioHeaderDefaults.absentMode) {
      if (this.bitwise.and(octalMode, CpioHeaderLayout.octalFileTypeMask) !== CpioHeaderDefaults.absentMode) {
        return NumberRadices.octal;
      }
      throw new FsError('Invalid cpio mode field.', 'archive');
    }
    return this.zeroModeRadix(data, offset);
  }

  /**
   * Handles the field reader operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the raw field operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @param index The index input.
   * @returns The resulting value.
   */
  private rawField(data: Buf, offset: number, index: number): string {
    const shift: number = index * this.fieldWidth;
    const start: number = offset + this.magicLength + shift;
    const end: number = offset
      + this.magicLength
      + this.fieldWidth
      + shift;
    return data.subarray(start, end).toString('ascii');
  }

  /**
   * Handles the zero mode radix operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @returns The resulting value.
   */
  private zeroModeRadix(data: Buf, offset: number): CpioRadix {
    const nameText: string = this.rawField(
      data,
      offset,
      CpioHeaderLayout.nameSizeFieldIndex,
    );
    const hexName: number = this.fields.parse(nameText, NumberRadices.hexadecimal);
    if (this.nameFits(
      data,
      offset,
      hexName,
    )) {
      return NumberRadices.hexadecimal;
    }
    const octalName: number | undefined = this.octalField.test(nameText)
      ? Number.parseInt(nameText, NumberRadices.octal)
      : NO_VALUE;
    if (typeof octalName !== 'undefined' && this.nameFits(
      data,
      offset,
      octalName,
    )) {
      return NumberRadices.octal;
    }
    throw new FsError('Truncated cpio name.', 'archive');
  }
}
