import type { Buf } from '@/core/readonly/buf.js';
import type { FileType } from '@/core/fs/file-type.js';
import type { MagicFileTypeDetector } from '@/core/fs/magic-file-type-detector.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Base matcher that detects a magic type and delegates acceptance to a subclass.
 */
export abstract class DetectedFileTypeMatcher {
  private readonly detector: Ro<MagicFileTypeDetector>;

  /**
   * Creates the detected file type matcher instance.
   *
   * @param detector The detector input.
   */
  public constructor(detector: Ro<MagicFileTypeDetector>) {
    this.detector = detector;
  }

  /**
   * Matches the configured value.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public match(data: Buf): FileType | undefined {
    const type: FileType = this.detector.detect(data);
    return this.accepts(type) ? type : NO_VALUE;
  }

  protected abstract accepts(type: Ro<FileType>): boolean;
}
