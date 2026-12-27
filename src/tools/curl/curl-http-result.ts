/** Final fetch response and the URL that produced it. */
export interface CurlHttpResult {
  readonly finalUrl: string;
  readonly response: Response;
}
