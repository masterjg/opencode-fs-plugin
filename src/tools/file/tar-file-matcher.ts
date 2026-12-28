import { DetectedFileTypeMatcher } from './detected-file-type-matcher.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { FileTypeMatching } from '../../core/fs/file-type-matching.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const TAR_MIME = 'application/x-tar';

/** Matches POSIX tar archives through the shared core file type detector. */
export class TarFileMatcher extends DetectedFileTypeMatcher implements FileTypeMatching {
  private readonly tarMime: string = TAR_MIME;

  protected accepts(type: Ro<FileType>): boolean {
    return type.mime === this.tarMime;
  }
}
