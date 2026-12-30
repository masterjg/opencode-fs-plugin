const ALL_PERMISSIONS = 0o777;

const EXECUTE_BIT = 0o1;

const EXECUTE_PERMISSIONS = 0o111;

const GROUP_PERMISSIONS = 0o070;

const NO_PERMISSIONS = 0;

const OTHER_PERMISSIONS = 0o007;

const READ_BIT = 0o4;

const READ_PERMISSIONS = 0o444;

const SET_GROUP_ID_BIT = 0o2000;

const SET_USER_ID_BIT = 0o4000;

const STICKY_BIT = 0o1000;

const TRIPLET_PERMISSION_MASK = 0o7;

const USER_PERMISSIONS = 0o700;

const WRITE_BIT = 0o2;

const WRITE_PERMISSIONS = 0o222;

/**
 * POSIX permission bit masks shared by symbolic and octal mode processing.
 */
export class PermissionBits {
  /**
   * Permissions for users, groups, and others.
   */
  public static readonly all = ALL_PERMISSIONS;

  /**
   * Execute permissions for users, groups, and others.
   */
  public static readonly execute = EXECUTE_PERMISSIONS;

  /**
   * Execute bit within one permission triplet.
   */
  public static readonly executeBit = EXECUTE_BIT;

  /**
   * Group permission bits. Provides the stored value.
   */
  public static readonly group = GROUP_PERMISSIONS;

  /**
   * No permission bits set.
   */
  public static readonly none = NO_PERMISSIONS;

  /**
   * Other permission bits. Provides the stored value.
   */
  public static readonly other = OTHER_PERMISSIONS;

  /**
   * Read permissions for users, groups, and others.
   */
  public static readonly read = READ_PERMISSIONS;

  /**
   * Read bit within one permission triplet.
   */
  public static readonly readBit = READ_BIT;

  /**
   * Set-group-ID bit.
   */
  public static readonly setGroupId = SET_GROUP_ID_BIT;

  /**
   * Set-user-ID bit.
   */
  public static readonly setUserId = SET_USER_ID_BIT;

  /**
   * Sticky bit.
   */
  public static readonly sticky = STICKY_BIT;

  /**
   * Read, write, and execute bits for one class.
   */
  public static readonly triplet = TRIPLET_PERMISSION_MASK;

  /**
   * User permission bits. Provides the stored value.
   */
  public static readonly user = USER_PERMISSIONS;

  /**
   * Write permissions for users, groups, and others.
   */
  public static readonly write = WRITE_PERMISSIONS;

  /**
   * Write bit within one permission triplet.
   */
  public static readonly writeBit = WRITE_BIT;
}
