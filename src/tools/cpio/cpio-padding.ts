/** Computes padding bytes needed to align a cpio field to four bytes. */
export interface CpioPadding {
  readonly padding: (value: number) => number;
}
