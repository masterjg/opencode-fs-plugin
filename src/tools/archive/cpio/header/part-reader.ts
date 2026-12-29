import type { Buf } from '@/core/readonly/buf.js';
import { FieldRecordParser as CpioFieldRecordParser } from '@/tools/archive/cpio/records/field-record-parser.js';
import { CpioHeaderLayout } from '@/tools/archive/cpio/header/cpio-header-layout.js';
import type { Parts as CpioHeaderParts } from '@/tools/archive/cpio/header/parts.js';
import type { Span as CpioMemberSpan } from '@/tools/archive/cpio/member/span.js';
import { FourByteCpioPadding } from '@/tools/archive/cpio/records/four-byte-cpio-padding.js';
import { FsError } from '@/core/errors/fs-error.js';

/** Reads cpio header names and computes GNU or legacy member spans. */
export class PartReader {
  private readonly fields: CpioFieldRecordParser = new CpioFieldRecordParser();

  private readonly padding: FourByteCpioPadding = new FourByteCpioPadding();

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
    const start: number = offset + CpioHeaderLayout.headerLength;
    return data.subarray(start, start + nameSize - CpioHeaderLayout.nameTerminatorLength).toString('utf8');
  }

  private memberSpan(
    data: Buf,
    offset: number,
    nameSize: number,
    size: number,
    legacyNamePadding: boolean,
  ): CpioMemberSpan {
    const nameStart: number = offset + CpioHeaderLayout.headerLength;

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
