import type { ArchiveEntryKind } from './archive-entry-kind.js';

/** Resolves an archive entry kind from a POSIX mode. */
export interface ArchiveEntryKindResolving {
  readonly resolve: (mode: number) => ArchiveEntryKind;
}
