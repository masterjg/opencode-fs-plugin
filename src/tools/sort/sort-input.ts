/** Input for the sort tool. */
export interface SortInput {
  readonly check?: boolean;
  readonly checkQuiet?: boolean;
  readonly dictionary?: boolean;
  readonly field?: number;
  readonly generalNumeric?: boolean;
  readonly humanNumeric?: boolean;
  readonly ignoreCase?: boolean;
  readonly ignoreLeadingBlanks?: boolean;
  readonly ignoreNonPrinting?: boolean;
  readonly keys?: string[];
  readonly numeric?: boolean;
  readonly paths?: string[];
  readonly reverse?: boolean;
  readonly separator?: string;
  readonly stable?: boolean;
  readonly unique?: boolean;
  readonly version?: boolean;
  readonly zeroTerminated?: boolean;
}
