const UNAVAILABLE_MILLISECONDS = 0;

/**
 * Sentinel values for unavailable stat timestamps.
 */
export class BirthTimeMarkers {
  /**
   * Birth timestamp in milliseconds when the platform cannot report it.
   */
  public static readonly unavailableMilliseconds = UNAVAILABLE_MILLISECONDS;
}
