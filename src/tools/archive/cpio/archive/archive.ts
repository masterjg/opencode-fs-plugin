import type { ArchiveMember } from '@/core/archive/members/member.js';

/** Decoded newc cpio archive entries. */
export interface CpioArchive {
  readonly entries: readonly ArchiveMember[];
}
