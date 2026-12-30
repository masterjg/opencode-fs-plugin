const FIELD_WIDTH = 8;

const FILE_SIZE_FIELD_INDEX = 6;

const GROUP_ID_FIELD_INDEX = 3;

const HEADER_LENGTH = 110;

const MAGIC_LENGTH = 6;

const MODE_FIELD_INDEX = 1;

const MTIME_FIELD_INDEX = 5;

const NAME_SIZE_FIELD_INDEX = 11;

const NAME_TERMINATOR_LENGTH = 1;

const OCTAL_FILE_TYPE_MASK = 0o170000;

const USER_ID_FIELD_INDEX = 2;

/**
 * Shared newc cpio header layout positions, widths, and mode masks.
 */
export class CpioHeaderLayout {
  /**
   * Character width of each numeric header field.
   */
  public static readonly fieldWidth = FIELD_WIDTH;

  /**
   * Index of the file size field. Provides the stored value.
   */
  public static readonly fileSizeFieldIndex = FILE_SIZE_FIELD_INDEX;

  /**
   * Index of the group id field. Provides the stored value.
   */
  public static readonly groupIdFieldIndex = GROUP_ID_FIELD_INDEX;

  /**
   * Byte length of the newc cpio header prefix.
   */
  public static readonly headerLength = HEADER_LENGTH;

  /**
   * Byte length of the newc cpio magic prefix.
   */
  public static readonly magicLength = MAGIC_LENGTH;

  /**
   * Index of the mode field. Provides the stored value.
   */
  public static readonly modeFieldIndex = MODE_FIELD_INDEX;

  /**
   * Index of the modification time field.
   */
  public static readonly mtimeFieldIndex = MTIME_FIELD_INDEX;

  /**
   * Index of the name size field. Provides the stored value.
   */
  public static readonly nameSizeFieldIndex = NAME_SIZE_FIELD_INDEX;

  /**
   * Byte length of the trailing NUL after a member name.
   */
  public static readonly nameTerminatorLength = NAME_TERMINATOR_LENGTH;

  /**
   * Octal mask selecting mode type bits.
   */
  public static readonly octalFileTypeMask = OCTAL_FILE_TYPE_MASK;

  /**
   * Index of the user id field. Provides the stored value.
   */
  public static readonly userIdFieldIndex = USER_ID_FIELD_INDEX;
}
