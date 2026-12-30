import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { Radix as CpioRadix } from '@/tools/archive/cpio/records/radix.js';

/**
 * One decoded cpio member record with next offset and radix.
 */
export interface DecodedMember {
  readonly entry: ArchiveMember | undefined;
  readonly next: number;
  readonly radix: CpioRadix;
}
