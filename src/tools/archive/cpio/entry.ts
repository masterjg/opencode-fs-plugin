import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One planned cpio extraction entry with resolved target and metadata.
 */
export interface Entry {
  readonly entry: ArchiveMember;
  readonly kind: ArchiveEntryKind;
  readonly name: string;
  readonly target: ResolvedTarget;
}
