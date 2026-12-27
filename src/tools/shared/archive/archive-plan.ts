import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** One planned extraction target with its archive entry kind. */
export interface ArchivePlan {
  readonly kind: ArchiveEntryKind;
  readonly target: ResolvedTarget;
}
