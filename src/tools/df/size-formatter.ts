/** Formats byte counts for df-style size columns. */
export interface SizeFormatter {
  readonly format: (bytes: number, human: boolean) => string;
}
