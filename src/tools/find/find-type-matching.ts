import type { FileTypeStats } from '@/core/fs/paths/file-type-stats.js';
import type { FindMatchType } from './find-match-type.js';
import type { FindPatterns } from './find-patterns.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Evaluates entry and filesystem type predicates. */
export interface FindTypeMatching {
  readonly filesystemType: (
    full: string,
    cache: Ro<Map<string, string>>,
    device: number,
  ) => Promise<string>;
  readonly matches: (stats: Ro<FileTypeStats>, expected: FindMatchType | undefined) => boolean;
  readonly matchesFilesystem: (
    full: string,
    stats: Ro<Stats>,
    patterns: Ro<FindPatterns>,
  ) => Promise<boolean>;
  readonly typeOf: (stats: Ro<FileTypeStats>) => string;
}
