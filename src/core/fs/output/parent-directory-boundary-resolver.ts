import * as path from 'node:path';

/** Boundary resolver returning the containing directory of an output file. */
export class ParentDirectoryBoundaryResolver {
  private readonly nodePath: typeof path = path;

  public resolve(full: string): string {
    return this.nodePath.dirname(full);
  }
}
