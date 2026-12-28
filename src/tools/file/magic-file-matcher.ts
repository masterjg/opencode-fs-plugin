import { DetectedFileTypeMatcher } from './detected-file-type-matcher.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { FileTypeMatching } from '../../core/fs/file-type-matching.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const NON_MAGIC_MIMES: readonly string[] = [
  'application/octet-stream',
  'application/x-tar',
  'inode/x-empty',
  'text/plain',
  'text/plain; charset=utf-8',
];

/** Matches content magic types using the shared core file type detector. */
export class MagicFileMatcher extends DetectedFileTypeMatcher implements FileTypeMatching {
  private readonly nonMagicMimes: ReadonlySet<string> = new Set(NON_MAGIC_MIMES);

  protected accepts(type: Ro<FileType>): boolean {
    return !this.nonMagicMimes.has(type.mime);
  }
}
