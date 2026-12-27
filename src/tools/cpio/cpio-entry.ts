import type { ArchiveEntryKind } from '@/tools/shared/archive/archive-entry-kind.js';
import type { CpioMember } from './cpio-member.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** One planned cpio extraction entry with resolved target and metadata. */
export interface CpioEntry {
  readonly entry: CpioMember;
  readonly kind: ArchiveEntryKind;
  readonly name: string;
  readonly target: ResolvedTarget;
}
