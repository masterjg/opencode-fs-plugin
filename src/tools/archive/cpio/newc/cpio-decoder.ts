import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Buf } from '@/core/readonly/buf.js';
import type { Archive as CpioArchive } from '@/tools/archive/cpio/archive/archive.js';
import type { DecodedMember as CpioDecodedMember } from '@/tools/archive/cpio/decoded-member.js';
import { RecordDecoder as CpioMemberRecordDecoder } from '@/tools/archive/cpio/member/record-decoder.js';
import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';
import { NO_VALUE } from '@/core/no-value.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Decodes newc cpio archives with strict and legacy name-padding fallback.
 */
export class CpioDecoder {
  private readonly members: CpioMemberRecordDecoder = new CpioMemberRecordDecoder();

  /**
   * Handles the decode operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public decode(data: Buf): CpioArchive {
    let firstError: unknown;
    try {
      return { entries: this.decodeWithPadding(data, false) };
    } catch (error: unknown) {
      firstError = error;
    }
    try {
      return { entries: this.decodeWithPadding(data, true) };
    } catch {
      throw firstError;
    }
  }

  /**
   * Handles the decode with padding operation.
   *
   * @param data The data input.
   * @param legacyNamePadding The legacy name padding input.
   * @returns The resulting value.
   */
  private decodeWithPadding(data: Buf, legacyNamePadding: boolean): ArchiveMember[] {
    const entries: ArchiveMember[] = [];
    let offset: number = SequenceIndexes.first;
    let radix: CpioRadix | undefined = NO_VALUE;
    for (;;) {
      const decoded: CpioDecodedMember = this.members.decode(
        data,
        offset,
        legacyNamePadding,
        radix,
      );
      radix ??= decoded.radix;
      const entry: ArchiveMember | undefined = decoded.entry;
      if (typeof entry === 'undefined') {
        return entries;
      }
      entries.push(entry);
      offset = decoded.next;
    }
  }
}
