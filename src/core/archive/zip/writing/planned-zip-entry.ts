import type * as yauzl from 'yauzl';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** One planned ZIP extraction entry with resolved target and metadata. */
export interface PlannedZipEntry {
  readonly entry: Ro<yauzl.Entry>;
  readonly kind: ArchiveEntryKind;
  readonly linkname: string | undefined;
  readonly mode: number;
  readonly name: string;
  readonly target: ResolvedTarget;
}
