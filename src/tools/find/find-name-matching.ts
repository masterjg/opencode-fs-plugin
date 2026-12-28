import type { FileTypeStats } from '@/core/fs/paths/file-type-stats.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Matches entry paths, names, and symlink targets. */
export interface FindNameMatching {
  readonly matches: (full: string, patterns: Ro<FindPatterns>) => boolean;
  readonly targetMatches: (
    full: string,
    stats: Ro<FileTypeStats>,
    patterns: Ro<FindPatterns>,
  ) => Promise<boolean>;
}
