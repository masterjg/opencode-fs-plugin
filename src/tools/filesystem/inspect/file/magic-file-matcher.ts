import { DetectedFileTypeMatcher } from '@/tools/filesystem/inspect/file/detected-file-type-matcher.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { Ro } from '@/core/readonly/ro.js';

const NON_MAGIC_MIMES: readonly string[] = [
  'application/octet-stream',
  'application/x-tar',
  'inode/x-empty',
  'text/plain',
  'text/plain; charset=utf-8',
];

/**
 * Matches content magic types using the shared core file type detector.
 */
export class MagicFileMatcher extends DetectedFileTypeMatcher {
  private readonly nonMagicMimes: ReadonlySet<string> = new Set(NON_MAGIC_MIMES);

  /**
   * Handles the accepts operation.
   *
   * @param type The type input.
   * @returns The resulting value.
   */
  protected accepts(type: Ro<FileType>): boolean {
    return !this.nonMagicMimes.has(type.mime);
  }
}
