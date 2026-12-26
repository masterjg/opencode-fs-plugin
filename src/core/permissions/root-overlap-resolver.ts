/** Determines whether a rule root overlaps a resource pattern. */
export interface RootOverlapResolver {
  readonly overlaps: (root: string, resource: string) => boolean;
}
