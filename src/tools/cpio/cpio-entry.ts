import type { ArchiveEntryKind } from '@/core/archive/archive-entry-kind.js';
import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** One planned cpio extraction entry with resolved target and metadata. */
export interface CpioEntry {
  readonly entry: ArchiveMember;
  readonly kind: ArchiveEntryKind;
  readonly name: string;
  readonly target: ResolvedTarget;
}
