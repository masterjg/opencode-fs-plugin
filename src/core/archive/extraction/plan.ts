import type { EntryKind as ArchiveEntryKind } from '../shared/entry-kind.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/** One planned extraction target with its archive entry kind. */
export interface Plan {
  readonly kind: ArchiveEntryKind;
  readonly target: ResolvedTarget;
}
