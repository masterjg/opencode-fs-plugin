/** Filters candidate roots to existing canonical directories. */
export interface ExistingDirectoryRootFilter {
  readonly filter: (roots: readonly string[], concurrency: number) => Promise<readonly string[]>;
}
