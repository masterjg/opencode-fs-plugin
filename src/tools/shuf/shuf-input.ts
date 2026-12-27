/** Input for the shuf tool. */
export interface ShufInput {
  readonly headCount?: number;
  readonly paths?: string[];
  readonly zeroTerminated?: boolean;
}
