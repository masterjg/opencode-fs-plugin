const COMPRESSION_DISABLED = 0;

const DEFAULT_COMPRESSION_LEVEL = 6;

const DEFAULT_DIRECTORY_MODE = 0o755;

const DEFAULT_FILE_MODE = 0o644;

const SYMLINK_FILE_MODE = 0o120777;

/**
 * Default ZIP entry compression and permission values.
 */
export class EntryDefaults {
  /**
   * Compression level that disables deflate compression.
   */
  public static readonly compressionDisabled = COMPRESSION_DISABLED;

  /**
   * Default deflate compression level.
   */
  public static readonly compressionLevel = DEFAULT_COMPRESSION_LEVEL;

  /**
   * Default directory entry permissions.
   */
  public static readonly directoryMode = DEFAULT_DIRECTORY_MODE;

  /**
   * Default regular file entry permissions.
   */
  public static readonly fileMode = DEFAULT_FILE_MODE;

  /**
   * Permissions and file type bits for symlink entries.
   */
  public static readonly symlinkMode = SYMLINK_FILE_MODE;
}
