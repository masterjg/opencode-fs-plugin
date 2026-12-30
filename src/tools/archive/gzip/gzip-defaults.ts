const COMPRESSION_LEVEL = 6;

/**
 * Default gzip compression settings shared by archive writers.
 */
export class GzipDefaults {
  /**
   * Default zlib compression level used when callers omit one.
   */
  public static readonly compressionLevel = COMPRESSION_LEVEL;
}
