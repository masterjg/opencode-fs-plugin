import type { Buf } from '@/core/support/readonly/buf.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { FileTypeDetector } from '@/core/fs/file-type-detector.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const NON_MAGIC_MIMES: readonly string[] = [
  'application/octet-stream',
  'application/x-tar',
  'inode/x-empty',
  'text/plain',
  'text/plain; charset=utf-8',
];

/** Matches content magic types using the shared core file type detector. */
export class MagicFileMatcher {
  private readonly detector: Ro<FileTypeDetector>;

  private readonly nonMagicMimes: ReadonlySet<string> = new Set(NON_MAGIC_MIMES);

  public constructor(detector: Ro<FileTypeDetector>) {
    this.detector = detector;
  }

  public match(data: Buf): FileType | undefined {
    const type: FileType = this.detector.detect(data);
    if (this.nonMagicMimes.has(type.mime)) {
      return NO_VALUE;
    }
    return type;
  }
}
