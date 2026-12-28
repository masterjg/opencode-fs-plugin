import type { Buf } from '@/core/support/readonly/buf.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { FileTypeMatching } from '../../core/fs/file-type-matching.js';
import type { MagicFileTypeDetector } from '@/core/fs/magic-file-type-detector.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Base matcher that detects a magic type and delegates acceptance to a subclass. */
export abstract class DetectedFileTypeMatcher implements FileTypeMatching {
  private readonly detector: Ro<MagicFileTypeDetector>;

  public constructor(detector: Ro<MagicFileTypeDetector>) {
    this.detector = detector;
  }

  public match(data: Buf): FileType | undefined {
    const type: FileType = this.detector.detect(data);
    return this.accepts(type) ? type : NO_VALUE;
  }

  protected abstract accepts(type: Ro<FileType>): boolean;
}
