import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';

/**
 * Stat predicates and numeric, time, and type fields consumed by stat formatting.
 */
export interface FileStats extends FileTypeStats {
  readonly atime: Date;
  readonly atimeMs: number | bigint;
  readonly birthtime: Date;
  readonly birthtimeMs: number | bigint;
  readonly blksize: number | bigint;
  readonly blocks: number | bigint;
  readonly ctime: Date;
  readonly ctimeMs: number | bigint;
  readonly dev: number | bigint;
  readonly gid: number | bigint;
  readonly ino: number | bigint;
  readonly mode: number | bigint;
  readonly mtime: Date;
  readonly mtimeMs: number | bigint;
  readonly nlink: number | bigint;
  readonly rdev: number | bigint;
  readonly size: number | bigint;
  readonly uid: number | bigint;
}
