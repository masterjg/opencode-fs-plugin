import type { Member as ArchiveMember } from '@/core/archive/members/member.js';

/**
 * Decoded newc cpio archive entries.
 */
export interface Archive {
  readonly entries: readonly ArchiveMember[];
}
