import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Buf } from '@/core/readonly/buf.js';
import type { DecodedMember as CpioDecodedMember } from '@/tools/archive/cpio/decoded-member.js';
import type { FieldRecord as CpioFieldRecord } from '@/tools/archive/cpio/records/field-record.js';
import { FieldRecordParser as CpioFieldRecordParser } from '@/tools/archive/cpio/records/field-record-parser.js';
import type { Header as CpioHeader } from '@/tools/archive/cpio/header/header.js';
import { CpioHeaderDefaults } from '@/tools/archive/cpio/header/cpio-header-defaults.js';
import { CpioHeaderLayout } from '@/tools/archive/cpio/header/cpio-header-layout.js';
import { PartReader as CpioHeaderPartReader } from '@/tools/archive/cpio/header/part-reader.js';
import type { Parts as CpioHeaderParts } from '@/tools/archive/cpio/header/parts.js';
import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';
import { FsError } from '@/core/errors/fs-error.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

const MAGIC = '070701';

const TRAILER = 'TRAILER!!!';

const TRAILING_PADDING_BYTE = 0;

/**
 * Decodes cpio member headers, trailers, and payload records.
 */
export class RecordDecoder {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly fields: CpioFieldRecordParser = new CpioFieldRecordParser();

  private readonly groupIdFieldIndex: typeof CpioHeaderLayout.groupIdFieldIndex = CpioHeaderLayout.groupIdFieldIndex;

  private readonly magic: string = MAGIC;

  private readonly modeFieldIndex: typeof CpioHeaderLayout.modeFieldIndex = CpioHeaderLayout.modeFieldIndex;

  private readonly mtimeFieldIndex: typeof CpioHeaderLayout.mtimeFieldIndex = CpioHeaderLayout.mtimeFieldIndex;

  private readonly parts: CpioHeaderPartReader = new CpioHeaderPartReader();

  private readonly trailer: string = TRAILER;

  private readonly trailingPaddingByte: number = TRAILING_PADDING_BYTE;

  private readonly userIdFieldIndex: typeof CpioHeaderLayout.userIdFieldIndex = CpioHeaderLayout.userIdFieldIndex;

  /**
   * Handles the decode operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @param legacyNamePadding The legacy name padding input.
   * @param preferred The preferred input.
   * @returns The resulting value.
   */
  public decode(
    data: Buf,
    offset: number,
    legacyNamePadding: boolean,
    preferred?: CpioRadix,
  ): CpioDecodedMember {
    const header: CpioHeader = this.decodeHeader(
      data,
      offset,
      legacyNamePadding,
      preferred,
    );
    const end: number = header.span.dataStart + header.size + header.span.dataPadding;
    if (header.name === this.trailer) {
      return this.trailerMember(
        data,
        end,
        header.radix,
      );
    }
    this.assertMode(header);
    if (end > data.length) {
      throw new FsError('Truncated cpio member.', 'archive');
    }
    return {
      entry: this.entryFrom(header, data),
      next: end,
      radix: header.radix,
    };
  }

  /**
   * Asserts the header start.
   *
   * @param data The data input.
   * @param offset The offset input.
   */
  private assertHeaderStart(data: Buf, offset: number): void {
    if (offset + CpioHeaderLayout.headerLength > data.length) {
      throw new FsError('Truncated cpio header.', 'archive');
    }
    if (data.subarray(offset, offset + CpioHeaderLayout.magicLength).toString('ascii') !== this.magic) {
      throw new FsError('Unsupported cpio format.', 'archive');
    }
  }

  /**
   * Asserts the mode.
   *
   * @param header The header input.
   */
  private assertMode(header: Ro<CpioHeader>): void {
    const mode: number = header.fields[this.modeFieldIndex];
    if (
      this.bitwise.and(mode, CpioHeaderLayout.octalFileTypeMask)
      === CpioHeaderDefaults.absentMode
    ) {
      throw new FsError('Invalid cpio mode field.', 'archive');
    }
  }

  /**
   * Handles the decode header operation.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @param legacyNamePadding The legacy name padding input.
   * @param preferred The preferred input.
   * @returns The resulting value.
   */
  private decodeHeader(
    data: Buf,
    offset: number,
    legacyNamePadding: boolean,
    preferred?: CpioRadix,
  ): CpioHeader {
    this.assertHeaderStart(data, offset);
    const record: CpioFieldRecord = this.fields.parse(
      data,
      offset,
      preferred,
    );
    const size: number = record.fields[CpioHeaderLayout.fileSizeFieldIndex];
    const nameSize: number = record.fields[CpioHeaderLayout.nameSizeFieldIndex];
    const parts: CpioHeaderParts = this.parts.read(
      data,
      offset,
      nameSize,
      size,
      legacyNamePadding,
    );
    return {
      fields: record.fields,
      name: parts.name,
      radix: record.radix,
      size,
      span: parts.span,
    };
  }

  /**
   * Handles the entry from operation.
   *
   * @param header The header input.
   * @param data The data input.
   * @returns The resulting value.
   */
  private entryFrom(header: Ro<CpioHeader>, data: Buf): ArchiveMember {
    return {
      data: data.subarray(
        header.span.dataStart,
        header.span.dataStart + header.size,
      ),
      gid: header.fields[this.groupIdFieldIndex],
      mode: header.fields[this.modeFieldIndex],
      mtime: header.fields[this.mtimeFieldIndex],
      name: header.name,
      uid: header.fields[this.userIdFieldIndex],
    };
  }

  /**
   * Handles the trailer member operation.
   *
   * @param data The data input.
   * @param end The end input.
   * @param radix The radix input.
   * @returns The resulting value.
   */
  private trailerMember(data: Buf, end: number, radix: CpioRadix): CpioDecodedMember {
    if (data.subarray(end).some((byte: number): boolean => byte !== this.trailingPaddingByte)) {
      throw new FsError('Trailing cpio data.', 'archive');
    }
    return {
      entry: NO_VALUE,
      next: end,
      radix,
    };
  }
}
