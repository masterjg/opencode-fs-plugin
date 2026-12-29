import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Archive as CpioArchive } from '../archive/archive.js';
import type { DecodedMember as CpioDecodedMember } from '../decoded-member.js';
import { RecordDecoder as CpioMemberRecordDecoder } from '../member/record-decoder.js';
import type { Radix as CpioRadix } from '../records/radix.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '@/core/support/no-value.js';

/** Decodes newc cpio archives with strict and legacy name-padding fallback. */
export class CpioDecoder {
  private readonly members: CpioMemberRecordDecoder = new CpioMemberRecordDecoder();

  private readonly zero: number = Digits.zero;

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

  private decodeWithPadding(data: Buf, legacyNamePadding: boolean): ArchiveMember[] {
    const entries: ArchiveMember[] = [];
    let offset: number = this.zero;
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
