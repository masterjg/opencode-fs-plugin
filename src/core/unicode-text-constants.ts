const BACKSLASH = '\\';

const EMPTY_LIST: readonly string[] = [];

const NEGATIVE_BYTES_BOUNDARY = 0;

const NEGATIVE_SIGN = -1;

const NEWLINE = '\n';

const POSITIVE_SIGN = 1;

const SINGLE_DECIMAL_LIMIT = 10;

const SINGLE_DECIMAL_PLACES = 1;

const SIZE_PATTERN: RegExp = /^(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?)(?<suffix>[KMGTPE]?)(?:i?B)?$/iu;

const SUFFIXES = 'KMGTPE';

const TAB = '\t';

const UNIT_MULTIPLIER_AT_BASE = 1;

/**
 * Constants shared by unicode text, escape, and byte-size utilities.
 */
export class UnicodeTextConstants {
  /**
   * Escape prefix character.
   */
  public static readonly backslash = BACKSLASH;

  /**
   * Shared empty list value.
   */
  public static readonly emptyList = EMPTY_LIST;

  /**
   * Byte boundary below zero.
   */
  public static readonly negativeBytesBoundary = NEGATIVE_BYTES_BOUNDARY;

  /**
   * Negative size sign multiplier.
   */
  public static readonly negativeSign = NEGATIVE_SIGN;

  /**
   * Line separator character.
   */
  public static readonly newline = NEWLINE;

  /**
   * Positive size sign multiplier.
   */
  public static readonly positiveSign = POSITIVE_SIGN;

  /**
   * Largest value shown with one decimal place.
   */
  public static readonly singleDecimalLimit = SINGLE_DECIMAL_LIMIT;

  /**
   * Decimal places used for small human sizes.
   */
  public static readonly singleDecimalPlaces = SINGLE_DECIMAL_PLACES;

  /**
   * Pattern matching human-readable size input.
   */
  public static readonly sizePattern = SIZE_PATTERN;

  /**
   * Supported binary size suffixes.
   */
  public static readonly suffixes = SUFFIXES;

  /**
   * Tab character.
   */
  public static readonly tab = TAB;

  /**
   * Multiplier used when no size suffix is present.
   */
  public static readonly unitMultiplierAtBase = UNIT_MULTIPLIER_AT_BASE;
}
