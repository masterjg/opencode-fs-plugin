/** Detects whether a child path lies within a parent directory. */
export interface SubpathChecker {
  readonly contains: (parent: string, child: string) => boolean;
}
