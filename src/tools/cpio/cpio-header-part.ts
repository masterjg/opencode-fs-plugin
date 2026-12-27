import type { Buf } from '@/core/support/readonly/buf.js';
import { CpioFieldRecordParser } from './parse-cpio-header.js';
import type { CpioFieldRecordParsing } from './cpio-field-record-parsing.js';
import type { CpioHeaderPartReading } from './cpio-header-part-reading.js';
import type { CpioHeaderParts } from './cpio-header-parts.js';
import type { CpioMemberSpan } from './cpio-member-span.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const HEADER_LENGTH = 110;
const PADDING = 4;

/** Reads cpio header names and computes GNU or legacy member spans. */
export class CpioHeaderPartReader implements CpioHeaderPartReading {
  private readonly alignment: number = PADDING;

  private readonly fields: Ro<CpioFieldRecordParsing> = new CpioFieldRecordParser();

  private readonly headerLength: number = HEADER_LENGTH;

  private readonly one: number = ONE;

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

  private align4(value: number): number {
    const remainder: number = value % this.alignment;
    return (this.alignment - remainder) % this.alignment;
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
      ? this.align4(nameSize)
      : this.align4(nameStart + nameSize);
    const dataStart: number = nameStart + nameSize + namePadding;
    if (dataStart > data.length || dataStart + size > data.length) {
      throw new FsError('Truncated cpio member.', 'archive');
    }
    const dataPadding: number = legacyNamePadding
      ? this.align4(size)
      : this.align4(dataStart + size);
    return {
      dataPadding,
      dataStart,
    };
  }
}
