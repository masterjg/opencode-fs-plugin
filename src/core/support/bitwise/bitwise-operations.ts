/** Integer bitwise operations for non-negative values. */
export interface BitwiseOperations {
  readonly and: (left: number, right: number) => number;
  readonly complement: (value: number, mask: number) => number;
  readonly or: (left: number, right: number) => number;
  readonly shiftRight: (value: number, bits: number) => number;
}
