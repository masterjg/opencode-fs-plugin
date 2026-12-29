/** Copied dd chunks and byte count. */
export interface DdCopyResult {
  readonly chunks: readonly Buffer[];
  readonly copied: number;
}
