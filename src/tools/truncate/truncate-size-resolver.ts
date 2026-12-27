/** Resolves a requested truncate size into an absolute byte count. */
export interface TruncateSizeResolver {
  readonly resolve: (
    current: number,
    referenceSize: number,
    size: string | undefined,
  ) => number;
}
