import type { ArchiveWalkOptions } from './archive-walk-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SourceMember } from './source-member.js';

/** Walks one directory source into archive member entries. */
export interface ArchiveMemberWalking {
  readonly walk: (
    full: string,
    name: string,
    options: Ro<ArchiveWalkOptions>,
  ) => Promise<SourceMember[]>;
}
