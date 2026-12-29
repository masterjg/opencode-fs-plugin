const KIBIBYTE = 1024;
const OCTAL_022 = 0o022;
const OCTAL_7777 = 0o7777;
const ONE_HUNDRED_EIGHTY_THREE = 183;
const SIXTEEN = 16;
const SIXTY = 60;
const TEN = 10;
const THOUSAND = 1000;
const TWELVE = 12;
const TWENTY_FOUR = 24;

/** Shared multi-digit and domain numeric constants. */
export class Values {
  /** Bytes in one kibibyte. */
  public static readonly kibibyte = KIBIBYTE;

  /** Initial umask value used while snapshotting the process umask. */
  public static readonly octal022 = OCTAL_022;

  /** Full permission-bit mask used when preserving file modes. */
  public static readonly octal7777 = OCTAL_7777;

  /** One hundred eighty-three. */
  public static readonly oneHundredEightyThree = ONE_HUNDRED_EIGHTY_THREE;

  /** Sixteen. */
  public static readonly sixteen = SIXTEEN;

  /** Sixty. */
  public static readonly sixty = SIXTY;

  /** Ten. */
  public static readonly ten = TEN;

  /** One thousand. */
  public static readonly thousand = THOUSAND;

  /** Twelve. */
  public static readonly twelve = TWELVE;

  /** Twenty-four. */
  public static readonly twentyFour = TWENTY_FOUR;
}
