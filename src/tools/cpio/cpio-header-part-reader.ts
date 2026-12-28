import type { Buf } from '@/core/support/readonly/buf.js';
import { CpioFieldRecordParser } from './cpio-field-record-parser.js';
import type { CpioFieldRecordParsing } from './cpio-field-record-parsing.js';
import type { CpioHeaderPartReading } from './cpio-header-part-reading.js';
import type { CpioHeaderParts } from './cpio-header-parts.js';
import type { CpioMemberSpan } from './cpio-member-span.js';
import type { CpioPadding } from './cpio-padding.js';
import { FourByteCpioPadding } from './four-byte-cpio-padding.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const HEADER_LENGTH = 110;

/** Reads cpio header names and computes GNU or legacy member spans. */
export class CpioHeaderPartReader implements CpioHeaderPartReading {
  private readonly fields: Ro<CpioFieldRecordParsing> = new CpioFieldRecordParser();

  private readonly headerLength: number = HEADER_LENGTH;

  private readonly one: number = ONE;

  private readonly padding: Ro<CpioPadding> = new FourByteCpioPadding();

  public read(
    data: Buf,
    offset: number,
    nameSize: number,
    size: number,
    legacyNamePadding: boolean,
  ): CpioHeaderParts {
    const name: string = this.headerName(
      data,
      offset,
      nameSize,
    );
    const span: CpioMemberSpan = this.memberSpan(
      data,
      offset,
      nameSize,
      size,
      legacyNamePadding,
    );
    return {
      name,
      span,
    };
  }

  private headerName(data: Buf, offset: number, nameSize: number): string {
    if (!this.fields.nameFits(
      data,
      offset,
      nameSize,
    )) {
      throw new FsError('Truncated cpio name.', 'archive');
    }
    const start: number = offset + this.headerLength;
    return data.subarray(start, start + nameSize - this.one).toString('utf8');
  }

  private memberSpan(
    data: Buf,
    offset: number,
    nameSize: number,
    size: number,
    legacyNamePadding: boolean,
  ): CpioMemberSpan {
    const nameStart: number = offset + this.headerLength;
    const namePadding: number = legacyNamePadding
      ? this.padding.padding(nameSize)
      : this.padding.padding(nameStart + nameSize);
    const dataStart: number = nameStart + nameSize + namePadding;
    if (dataStart > data.length || dataStart + size > data.length) {
      throw new FsError('Truncated cpio member.', 'archive');
    }
    const dataPadding: number = legacyNamePadding
      ? this.padding.padding(size)
      : this.padding.padding(dataStart + size);
    return {
      dataPadding,
      dataStart,
    };
  }
}
