const REDIRECT_STATUS_MAXIMUM = 400;

const REDIRECT_STATUS_MINIMUM = 300;

/**
 * HTTP status code bounds that identify redirect responses.
 */
export class RedirectStatusRange {
  /**
   * Exclusive upper bound of the redirect status range.
   */
  public static readonly maximum = REDIRECT_STATUS_MAXIMUM;

  /**
   * Inclusive lower bound of the redirect status range.
   */
  public static readonly minimum = REDIRECT_STATUS_MINIMUM;
}
