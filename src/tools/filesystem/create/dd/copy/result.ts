/**
 * Copied dd chunks and byte count.
 */
export interface Result {
  readonly chunks: readonly Buffer[];
  readonly copied: number;
}
