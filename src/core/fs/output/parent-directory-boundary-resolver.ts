import * as path from 'node:path';

/**
 * Boundary resolver returning the containing directory of an output file.
 */
export class ParentDirectoryBoundaryResolver {
  private readonly nodePath: typeof path = path;

  /**
   * Resolves the configured value.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public resolve(full: string): string {
    return this.nodePath.dirname(full);
  }
}
