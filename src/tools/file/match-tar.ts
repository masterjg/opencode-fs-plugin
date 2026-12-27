import type { Buf } from '@/core/support/readonly/buf.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { FileTypeDetector } from '@/core/fs/file-type-detector.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const TAR_MIME = 'application/x-tar';

/** Matches POSIX tar archives through the shared core file type detector. */
export class TarFileMatcher {
  private readonly detector: Ro<FileTypeDetector>;

  private readonly tarMime: string = TAR_MIME;

  public constructor(detector: Ro<FileTypeDetector>) {
    this.detector = detector;
  }

  public match(data: Buf): FileType | undefined {
    const type: FileType = this.detector.detect(data);
    return type.mime === this.tarMime ? type : NO_VALUE;
  }
}
