import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { Buf } from '@/core/support/readonly/buf.js';

/** Decodes all member records from a Unix ar archive buffer. */
export interface ArMemberDecoding {
  readonly decode: (data: Buf) => ArchiveMember[];
}
