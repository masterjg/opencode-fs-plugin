import type { ArchiveMember } from '@/core/archive/members/member.js';
import type { CpioRadix } from './records/radix.js';

/** One decoded cpio member record with next offset and radix. */
export interface CpioDecodedMember {
  readonly entry: ArchiveMember | undefined;
  readonly next: number;
  readonly radix: CpioRadix;
}
