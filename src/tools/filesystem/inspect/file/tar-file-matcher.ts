import { DetectedFileTypeMatcher } from '@/tools/filesystem/inspect/file/detected-file-type-matcher.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { Ro } from '@/core/readonly/ro.js';

const TAR_MIME = 'application/x-tar';

/**
 * Matches POSIX tar archives through the shared core file type detector.
 */
export class TarFileMatcher extends DetectedFileTypeMatcher {
  private readonly tarMime: string = TAR_MIME;

  /**
   * Handles the accepts operation.
   *
   * @param type The type input.
   * @returns The resulting value.
   */
  protected accepts(type: Ro<FileType>): boolean {
    return type.mime === this.tarMime;
  }
}
