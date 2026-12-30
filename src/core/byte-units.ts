const BYTES_PER_GIBIBYTE = 1_073_741_824;

const BYTES_PER_KIBIBYTE = 1_024;

const BYTES_PER_MEBIBYTE = 1_048_576;

const BYTES_PER_PEBIBYTE = 1_125_899_906_842_624;

const BYTES_PER_TEBIBYTE = 1_099_511_627_776;

/**
 * Binary byte-size units.
 */
export class ByteUnits {
  /**
   * Bytes in one gibibyte.
   */
  public static readonly bytesPerGibibyte = BYTES_PER_GIBIBYTE;

  /**
   * Bytes in one kibibyte.
   */
  public static readonly bytesPerKibibyte = BYTES_PER_KIBIBYTE;

  /**
   * Bytes in one mebibyte.
   */
  public static readonly bytesPerMebibyte = BYTES_PER_MEBIBYTE;

  /**
   * Bytes in one pebibyte.
   */
  public static readonly bytesPerPebibyte = BYTES_PER_PEBIBYTE;

  /**
   * Bytes in one tebibyte.
   */
  public static readonly bytesPerTebibyte = BYTES_PER_TEBIBYTE;
}
