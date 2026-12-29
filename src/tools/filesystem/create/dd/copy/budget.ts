/** Byte limits derived from dd skip, seek, and count options. */
export interface DdCopyBudget {
  readonly maxBytes: number;
  readonly seekBytes: number;
  readonly skipBytes: number;
}
