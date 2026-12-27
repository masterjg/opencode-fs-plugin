/** Wraps base64 output into encoded lines. */
export interface Base64Wrapping {
  readonly wrap: (encoded: string, width: number) => string;
}
