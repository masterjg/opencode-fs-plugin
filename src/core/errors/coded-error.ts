/**
 * Error contract carrying a stable machine-readable code.
 */
export interface CodedError extends Error {
  readonly code: string;
}
