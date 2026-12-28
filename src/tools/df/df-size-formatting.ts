/** Formats byte counts for df-style size columns. */
export interface DfSizeFormatting {
  readonly format: (bytes: number, human: boolean) => string;
}
