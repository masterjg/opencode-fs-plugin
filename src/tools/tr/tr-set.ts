/** Expands and complements tr character sets. */
export interface TrSetExpansion {
  readonly complement: (set: readonly string[]) => string[];
  readonly expand: (value: string) => string[];
}
