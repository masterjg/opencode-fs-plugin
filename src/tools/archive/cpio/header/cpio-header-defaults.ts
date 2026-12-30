const ABSENT_MODE = 0;

const ABSENT_OWNER_ID = 0;

/**
 * Numeric defaults for missing newc cpio header fields.
 */
export class CpioHeaderDefaults {
  /**
   * Mode value treated as an absent or untyped mode.
   */
  public static readonly absentMode = ABSENT_MODE;

  /**
   * Owner identifier recorded when no owner applies.
   */
  public static readonly absentOwnerId = ABSENT_OWNER_ID;
}
