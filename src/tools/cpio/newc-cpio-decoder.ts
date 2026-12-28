import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { CpioArchive } from './cpio-archive.js';
import type { CpioDecodedMember } from './cpio-decoded-member.js';
import type { CpioDecoding } from './cpio-decoding.js';
import type { CpioMemberDecoding } from './cpio-member-decoding.js';
import { CpioMemberRecordDecoder } from './cpio-member-record-decoder.js';
import type { CpioRadix } from './cpio-radix.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Decodes newc cpio archives with strict and legacy name-padding fallback. */
export class NewcCpioDecoder implements CpioDecoding {
  private readonly members: Ro<CpioMemberDecoding> = new CpioMemberRecordDecoder();

  private readonly zero: number = ZERO;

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
