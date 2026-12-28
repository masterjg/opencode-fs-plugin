import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioDecodedMember } from './cpio-decoded-member.js';
import type { CpioFieldRecord } from './cpio-field-record.js';
import { CpioFieldRecordParser } from './cpio-field-record-parser.js';
import type { CpioFieldRecordParsing } from './cpio-field-record-parsing.js';
import type { CpioHeader } from './cpio-header.js';
import { CpioHeaderPartReader } from './cpio-header-part-reader.js';
import type { CpioHeaderPartReading } from './cpio-header-part-reading.js';
import type { CpioHeaderParts } from './cpio-header-parts.js';
import type { CpioMemberDecoding } from './cpio-member-decoding.js';
import type { CpioRadix } from './cpio-radix.js';
import { FIVE } from '@/core/support/numbers/five.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HEADER_LENGTH = 110;
const MAGIC = '070701';
const MAGIC_END = 6;
const NAME_INDEX = 11;
const SIZE_INDEX = 6;
const TRAILER = 'TRAILER!!!';
const FILE_TYPE_MASK = 0o170000;

/** Decodes cpio member headers, trailers, and payload records. */
export class CpioMemberRecordDecoder implements CpioMemberDecoding {
  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly fields: Ro<CpioFieldRecordParsing> = new CpioFieldRecordParser();

  private readonly five: typeof FIVE = FIVE;

  private readonly headerLength: number = HEADER_LENGTH;

  private readonly magic: string = MAGIC;

  private readonly magicEnd: number = MAGIC_END;

  private readonly nameIndex: typeof NAME_INDEX = NAME_INDEX;

  private readonly octalFileTypeMask: number = FILE_TYPE_MASK;

  private readonly one: typeof ONE = ONE;

  private readonly parts: Ro<CpioHeaderPartReading> = new CpioHeaderPartReader();

  private readonly sizeIndex: typeof SIZE_INDEX = SIZE_INDEX;

  private readonly three: typeof THREE = THREE;

  private readonly trailer: string = TRAILER;

  private readonly two: typeof TWO = TWO;

  private readonly zero: number = ZERO;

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

  private assertHeaderStart(data: Buf, offset: number): void {
    if (offset + this.headerLength > data.length) {
      throw new FsError('Truncated cpio header.', 'archive');
    }
    if (data.subarray(offset, offset + this.magicEnd).toString('ascii') !== this.magic) {
      throw new FsError('Unsupported cpio format.', 'archive');
    }
  }

  private assertMode(header: Ro<CpioHeader>): void {
    if (this.bitwise.and(header.fields[this.one], this.octalFileTypeMask) === this.zero) {
      throw new FsError('Invalid cpio mode field.', 'archive');
    }
  }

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
    const size: number = record.fields[this.sizeIndex];
    const nameSize: number = record.fields[this.nameIndex];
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

  private entryFrom(header: Ro<CpioHeader>, data: Buf): ArchiveMember {
    return {
      data: data.subarray(
        header.span.dataStart,
        header.span.dataStart + header.size,
      ),
      gid: header.fields[this.three],
      mode: header.fields[this.one],
      mtime: header.fields[this.five],
      name: header.name,
      uid: header.fields[this.two],
    };
  }

  private trailerMember(data: Buf, end: number, radix: CpioRadix): CpioDecodedMember {
    if (data.subarray(end).some((byte: number): boolean => byte !== this.zero)) {
      throw new FsError('Trailing cpio data.', 'archive');
    }
    return {
      entry: NO_VALUE,
      next: end,
      radix,
    };
  }
}
