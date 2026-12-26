/** Converts numeric or bigint stat values into numbers. */
export interface StatNumberConverter {
  readonly toNumber: (value: number | bigint) => number;
}
