const DEFAULT_UMASK = 0o022;

const FULL_PERMISSIONS = 0o7777;

/**
 * Shared POSIX permission masks.
 */
export class FileModeMasks {
  /**
   * Default process umask used when reading modes.
   */
  public static readonly defaultUmask = DEFAULT_UMASK;

  /**
   * Full permission and mode-type bit mask.
   */
  public static readonly fullPermissions = FULL_PERMISSIONS;
}
