const HEADER_LENGTH = 60;

const ID_WIDTH = 6;

const MODE_WIDTH = 8;

const NAME_WIDTH = 16;

const PADDING_ALIGNMENT = 2;

const SIZE_WIDTH = 10;

const TIME_WIDTH = 12;

/**
 * Fixed Unix ar header widths, length, and member padding alignment.
 */
export class ArHeaderLayout {
  /**
   * Byte length of one ar member header.
   */
  public static readonly headerLength = HEADER_LENGTH;

  /**
   * Width of a numeric uid or gid field.
   */
  public static readonly idWidth = ID_WIDTH;

  /**
   * Width of the octal mode field.
   */
  public static readonly modeWidth = MODE_WIDTH;

  /**
   * Width of the GNU short member name field.
   */
  public static readonly nameWidth = NAME_WIDTH;

  /**
   * Byte alignment applied between ar members.
   */
  public static readonly paddingAlignment = PADDING_ALIGNMENT;

  /**
   * Width of the decimal member size field.
   */
  public static readonly sizeWidth = SIZE_WIDTH;

  /**
   * Width of the decimal modification time field.
   */
  public static readonly timeWidth = TIME_WIDTH;
}
