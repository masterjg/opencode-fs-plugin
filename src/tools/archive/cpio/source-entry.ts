import type { ArchiveMember } from '@/core/archive/members/member.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** One collected cpio create source entry and whether it is a directory. */
export interface CpioSourceEntry {
  readonly directory: boolean;
  readonly entry: ArchiveMember;
  readonly target: ResolvedTarget;
}
