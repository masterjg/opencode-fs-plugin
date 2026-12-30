import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One collected cpio create source entry and whether it is a directory.
 */
export interface SourceEntry {
  readonly directory: boolean;
  readonly entry: ArchiveMember;
  readonly target: ResolvedTarget;
}
