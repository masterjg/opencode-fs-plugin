/** Validates mutually exclusive line and byte range options. */
export interface RangeOptionValidating {
  readonly assertLinesOrBytes: (lines: number | undefined, bytes: number | undefined) => void;
}
