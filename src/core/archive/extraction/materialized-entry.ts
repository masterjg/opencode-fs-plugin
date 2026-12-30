import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';

/**
 * One archive entry ready to write to the filesystem.
 */
export interface MaterializedEntry {
  readonly data?: Buffer | undefined;
  readonly kind: ArchiveEntryKind;
  readonly linkname?: string | undefined;
  readonly mode: number;
  readonly target: ResolvedTarget;
}
