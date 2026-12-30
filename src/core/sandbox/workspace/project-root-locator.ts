/**
 * Finds the enclosing project root for a starting directory.
 */
export interface ProjectRootLocator {
  readonly find: (directory: string) => Promise<string>;
}
