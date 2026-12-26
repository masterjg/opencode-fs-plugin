/** Selects a minimal root set without nested descendants. */
export interface MinimalRootSelector {
  readonly select: (roots: readonly string[]) => readonly string[];
}
