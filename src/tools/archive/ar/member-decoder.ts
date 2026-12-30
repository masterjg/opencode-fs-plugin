import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Header as ArHeader } from '@/tools/archive/ar/header.js';
import { ArHeaderLayout } from '@/tools/archive/ar/ar-header-layout.js';
import { HeaderParser as ArHeaderParser } from '@/tools/archive/ar/header-parser.js';
import type { Buf } from '@/core/readonly/buf.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const MAGIC = '!<arch>\n';

const SLASH = '/';

const EMPTY = '';

interface DecodedRecord {
  readonly member: ArchiveMember | undefined;
  readonly next: number;
}

/**
 * Decodes Unix ar archives with GNU short names and two-byte padding.
 */
export class MemberDecoder {
  private readonly headers: ArHeaderParser = new ArHeaderParser();

  private readonly magic: string = MAGIC;

  private readonly magicLength: number = MAGIC.length;

  /**
   * Handles the member for operation.
   *
   * @param header The header input.
   * @param data The data input.
   * @param dataStart The data start input.
   * @returns The resulting value.
   */
  private static memberFor(
    header: ArHeader,
    data: Buf,
    dataStart: number,
  ): ArchiveMember | undefined {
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

  /**
   * Handles the decode operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public decode(data: Buf): ArchiveMember[] {
    if (data.subarray(SequenceIndexes.first, this.magicLength).toString('ascii') !== this.magic) {
      throw new FsError('Not an ar archive.', 'archive');
    }
    const members: ArchiveMember[] = [];
    let offset: number = this.magicLength;
    while (offset + ArHeaderLayout.headerLength <= data.length) {
      const decoded: DecodedRecord = this.readMember(data, offset);
      if (typeof decoded.member !== 'undefined') {
        members.push(decoded.member);
      }
      offset = decoded.next;
    }
    return members;
  }

  /**
   * Reads the member.
   *
   * @param data The data input.
   * @param offset The offset input.
   * @returns The resulting value.
   */
  private readMember(data: Buf, offset: number): DecodedRecord {
    const headerText: string = data
      .subarray(offset, offset + ArHeaderLayout.headerLength)
      .toString('ascii');
    const header: ArHeader = this.headers.parse(headerText);
    const dataStart: number = offset + ArHeaderLayout.headerLength;
    const padding: number = header.size % ArHeaderLayout.paddingAlignment;
    const next: number = dataStart + header.size + padding;
    if (dataStart + header.size > data.length) {
      throw new FsError('Truncated ar member.', 'archive');
    }
    return {
      member: MemberDecoder.memberFor(
        header,
        data,
        dataStart,
      ),
      next,
    };
  }
}
