import type { ArHeader } from './ar-header.js';
import { ArHeaderParser } from './ar-header-parser.js';
import type { ArHeaderParsing } from './ar-header-parsing.js';
import type { ArMember } from './ar-member.js';
import type { ArMemberDecoding } from './ar-member-decoding.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const MAGIC = '!<arch>\n';
const HEADER_LENGTH = 60;
const SLASH = '/';
const EMPTY = '';

interface DecodedRecord {
  readonly member: ArMember | undefined;
  readonly next: number;
}

/** Decodes Unix ar archives with GNU short names and two-byte padding. */
export class ArMemberDecoder implements ArMemberDecoding {
  private readonly headerLength: number = HEADER_LENGTH;

  private readonly headers: ArHeaderParsing = new ArHeaderParser();

  private readonly magic: string = MAGIC;

  private readonly magicLength: number = MAGIC.length;

  private readonly two: number = TWO;

  private readonly zero: number = ZERO;

  private static memberFor(
    header: ArHeader,
    data: Buf,
    dataStart: number,
  ): ArMember | undefined {
    if (
      header.name === EMPTY
      || header.name === SLASH
      || header.name.startsWith(SLASH)
    ) {
      return NO_VALUE;
    }
    return {
      data: data.subarray(dataStart, dataStart + header.size),
      gid: header.gid,
      mode: header.mode,
      mtime: header.mtime,
      name: header.name,
      uid: header.uid,
    };
  }

  public decode(data: Buf): ArMember[] {
    if (data.subarray(this.zero, this.magicLength).toString('ascii') !== this.magic) {
      throw new FsError('Not an ar archive.', 'archive');
    }
    const members: ArMember[] = [];
    let offset: number = this.magicLength;
    while (offset + this.headerLength <= data.length) {
      const decoded: DecodedRecord = this.readMember(data, offset);
      if (typeof decoded.member !== 'undefined') {
        members.push(decoded.member);
      }
      offset = decoded.next;
    }
    return members;
  }

  private readMember(data: Buf, offset: number): DecodedRecord {
    const headerText: string = data
      .subarray(offset, offset + this.headerLength)
      .toString('ascii');
    const header: ArHeader = this.headers.parse(headerText);
    const dataStart: number = offset + this.headerLength;
    const padding: number = header.size % this.two;
    const next: number = dataStart + header.size + padding;
    if (dataStart + header.size > data.length) {
      throw new FsError('Truncated ar member.', 'archive');
    }
    return {
      member: ArMemberDecoder.memberFor(
        header,
        data,
        dataStart,
      ),
      next,
    };
  }
}
