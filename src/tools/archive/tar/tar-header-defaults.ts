const NO_DEVICE_NUMBER = 0;

/**
 * Shared tar member header defaults for omitted numeric fields.
 */
export class TarHeaderDefaults {
  /**
   * Device number recorded when no device applies.
   */
  public static readonly noDeviceNumber = NO_DEVICE_NUMBER;
}
