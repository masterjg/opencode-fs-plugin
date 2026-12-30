import type { BoundedDirectoryCopier } from '@/core/fs/copy/operations/bounded-directory-copier.js';
import type { GuardedFileCopier } from '@/core/fs/copy/entries/guarded-file-copier.js';
import type { SymlinkTargetCopier } from '@/core/fs/copy/operations/symlink-target-copier.js';

/**
 * Entry copiers shared by copy fixtures.
 */
export interface EntryCopiers {
  readonly directoryCopier: BoundedDirectoryCopier;
  readonly fileCopier: GuardedFileCopier;
  readonly linkCopier: SymlinkTargetCopier;
}
